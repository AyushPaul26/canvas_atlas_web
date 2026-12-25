// The visitor classroom shares lesson validation, visual repair and memory across providers.
// Only Groq retries across the configured Groq pool. A selected NVIDIA lesson stays on NVIDIA.
import type { z } from 'zod';
import { NEMOTRON_ID, SUPER_ID, type aiRequest } from '../../../../packages/protocol/src/classroom.ts';
import { ClientError } from '../repository.ts';
import { mistakeInstructions } from '../teaching/mistakes.ts';
import { finishLesson, lessonInput, lessonInstructions } from '../providers.ts';
import { delivers, sceneTurn, shorter } from './scenes.ts';
import { scenesRequested } from '../teaching/scene-instructions.ts';
import { visualModel } from '../../../../packages/protocol/src/visual-library.ts';
import { chosenArea } from '../../../../packages/teacher/src/live/plan-visuals.ts';
import type { Report } from '../teaching/stream.ts';
import { OUTLINE_RULES, TURN_FORMAT_RULES, tidyOutline, tidyStudy, tidyTurn } from './tidy.ts';

export const DEMO_MODEL = { id: 'groq', name: 'Groq · Fast tutor', image: false };
export const SUPER = { id: SUPER_ID, name: 'Nemotron 3.5 Super VL · NVIDIA', image: false };
export const NEMOTRON = { id: NEMOTRON_ID, name: 'Nemotron 3 Ultra · NVIDIA', image: false };
const nvidiaEndpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';
export const GROQ_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
const endpoint = 'https://api.groq.com/openai/v1/chat/completions';

export type Tutor = {
  generate(input: z.infer<typeof aiRequest>, signal: AbortSignal, report?: Report, memory?: string): Promise<unknown>;
};
type Fault = { busyFor: number } | { invalid: true };

// NVIDIA returns reasoning and the answer on separate channels. Accumulate only the answer,
// then let the usual lesson validators check it before any student sees the result.
async function readNvidia(r: Response, signal: AbortSignal) {
  if (!r.body) throw new ClientError('NVIDIA returned no answer. Please retry.', 502);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '', content = '', reason = '', total = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.length;
      if (total > 2000000) throw Error('Response too large');
      pending += part.value;
      const lines = pending.split('\n');
      pending = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          if (reason !== 'stop') throw Error('Unfinished response');
          return { choices: [{ message: { content }, finish_reason: reason }] };
        }
        if (!data) continue;
        const event = JSON.parse(data);
        if (event.error) throw Error('Upstream failure');
        const choice = event.choices?.[0];
        if (typeof choice?.delta?.content === 'string') content += choice.delta.content;
        if (choice?.finish_reason) reason = choice.finish_reason;
      }
    }
  } catch {
    signal.throwIfAborted();
  } finally {
    await reader.cancel().catch(() => {});
  }
  throw new ClientError('Nemotron stopped before the answer was complete. Retry or select Groq.', 502);
}

// Reasoning models think briefly, and none of that thinking is sent back: it costs tokens the minute allowance needs.
function tuning(model: string, drawing: boolean) {
  // A picture drawn from nothing needs a little planning.
  if (model.startsWith('openai/gpt-oss')) return { reasoning_effort: drawing ? 'medium' : 'low', include_reasoning: false };
  if (/qwen3/.test(model)) return { reasoning_effort: 'none' };
  return {};
}
function seconds(header: string | null) {
  const n = Number(header);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 3600) : 0;
}

// A turn's or roadmap's form is repaired before the classroom checks it (see tidy.ts). Text that is not JSON is left
// to fail there.
function tidy(task: string, text: string, planned?: string | null) {
  const repair =
    task === 'turn' ? (raw: unknown) => tidyTurn(raw, planned) : task === 'outline' ? tidyOutline : task === 'study' ? tidyStudy : undefined;
  if (!repair) return text;
  try {
    // Special spaces and hyphens would keep a spoken name from matching its label.
    const plain = text.replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u2010\u2011]/g, '-');
    return JSON.stringify(repair(JSON.parse(plain.trim().replace(/^`{3}(?:json)?\s*|\s*`{3}$/gi, ''))));
  } catch {
    return text;
  }
}

type TutorOptions = {
    models?: string[];
    request?: typeof fetch;
    now?: () => number;
    log?: (line: string) => void;
    /** One line per answered request: the model, its tokens and time, never the content. */
    usage?: (line: string) => void;
};

export function groqTutor(key: string, options: TutorOptions = {}): Tutor {
  return openTutor(key, DEMO_MODEL.id, options.models?.length ? options.models : GROQ_MODELS, options);
}

export function nemotronTutor(key: string, options: Omit<TutorOptions, 'models'> = {}): Tutor {
  return openTutor(key, NEMOTRON.id, [NEMOTRON.id], options);
}

function openTutor(key: string, selected: string, models: string[], options: TutorOptions): Tutor {
  const nvidia = selected === NEMOTRON.id;
  const request = options.request ?? fetch;
  const now = options.now ?? Date.now;
  const log = options.log ?? ((line: string) => console.warn(line));
  const usage = options.usage ?? (() => {});
  // A model that answered "too many requests" rests until Groq says it has room again.
  const resting = new Map<string, number>();

  async function ask(
    model: string,
    system: string,
    user: string,
    json: boolean,
    drawing: boolean,
    signal: AbortSignal,
  ): Promise<Fault | { text: string; reported: string }> {
    let r: Response;
    const started = now();
    try {
      r = await request(nvidia ? nvidiaEndpoint : endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(nvidia ? 90000 : 45000)]),
        headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          ...(nvidia
            ? {
                max_tokens: 16384,
                temperature: 1,
                top_p: 0.95,
                stream: true,
                chat_template_kwargs: { enable_thinking: true },
              }
            : {
                max_completion_tokens: 4000,
                ...(json ? { response_format: { type: 'json_object' } } : {}),
                ...tuning(model, drawing),
              }),
        }),
      });
    } catch (e) {
      signal.throwIfAborted();
      if (nvidia) throw new ClientError('NVIDIA did not respond in time. Retry or choose Groq.', 504);
      log('Groq could not be reached (' + model + '): ' + (e as Error).message);
      return { busyFor: 15 };
    }
    if (r.ok) {
      const body = (nvidia && r.headers.get('content-type')?.includes('text/event-stream')
        ? await readNvidia(r, signal)
        : await r.json().catch(() => null)) as {
        model?: string;
        choices?: { message?: { content?: string }; finish_reason?: string }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      } | null;
      usage(
        'AI ' +
          model +
          ': ' +
          (body?.usage?.prompt_tokens ?? '?') +
          ' in, ' +
          (body?.usage?.completion_tokens ?? '?') +
          ' out, ' +
          (now() - started) +
          ' ms',
      );
      const choice = body?.choices?.[0];
      const text = choice?.message?.content;
      if (typeof text !== 'string' || !text.trim() || choice?.finish_reason === 'length') return { invalid: true };
      return { text, reported: typeof body?.model === 'string' ? body.model.slice(0, 160) : model };
    }
    if (nvidia) {
      // Never let raw provider errors, request data or reasoning enter a classroom response or log.
      log('NVIDIA HTTP ' + r.status);
      await r.body?.cancel().catch(() => {});
      if (r.status === 404) throw new ClientError('NVIDIA could not serve this model. Choose another teaching model or retry later.', 502);
      if (r.status === 402) throw new ClientError('NVIDIA has no available credits for this model.', 422);
      if (r.status === 401 || r.status === 403)
        throw new ClientError('NVIDIA rejected this key. Check access to this model.', 422);
      if (r.status === 429)
        throw new ClientError('Nemotron is busy. Try again later or switch to Groq.', 429, 'busy-ai');
      if (r.status === 400 || r.status === 413 || r.status === 422)
        throw new ClientError('Nemotron rejected this request. Try a shorter lesson or switch to Groq.', 422);
      throw new ClientError('Nemotron is unavailable (NVIDIA ' + r.status + '). Retry or switch to Groq.', 502);
    }
    const fault = (await r.json().catch(() => null)) as { error?: { code?: string; type?: string } } | null;
    const code = fault?.error?.code ?? fault?.error?.type ?? '';
    // Groq checks JSON mode itself and rejects a reply that is not JSON.
    if (code === 'json_validate_failed') return { invalid: true };
    if (r.status === 429) return { busyFor: seconds(r.headers.get('retry-after')) || 60 };
    if (r.status === 413 || /context_length|request_too_large/.test(code))
      throw new ClientError('That is too long for the free model. Try a shorter question.', 413);
    log('Groq refused a request (' + model + '): ' + r.status + ' ' + code);
    // A model withdrawn from the free tier or a passing outage: try the others, and this one again later.
    return { busyFor: r.status >= 500 ? 15 : 600 };
  }

  return {
    async generate(input, signal, report, memory) {
      if (input.task === 'read' || input.image)
        throw new ClientError('Reading handwriting is not part of the live demo. Type the work instead.', 422);
      report?.('thinking');
      const requested = nvidia && input.model === SUPER.id ? SUPER.id : selected;
      const area = chosenArea(input.context);
      // Steps on the living board get a brief of their own, with what this step's visual needs.
      const living = input.task === 'turn' && scenesRequested(input.context) ? sceneTurn(input.command, area) : undefined;
      const system = lessonInstructions(input.task, memory, area, living) + mistakeInstructions(input) + (input.task === 'turn' ? TURN_FORMAT_RULES : input.task === 'outline' ? OUTLINE_RULES : '');
      const user = lessonInput(input.command ? { ...input, command: shorter(input.command) } : input);
      const json = input.task !== 'ask';
      // Each model tries at most once, so an unusable reply moves on to the next one (about a second each).
      let last: ClientError | undefined;
      // A step that opens without the picture it was planned around is worth one more model.
      const promised = !!living && input.command?.event.kind === 'start';
      let plain: ReturnType<typeof finishLesson> | undefined;
      for (const model of nvidia ? [requested] : models) {
        if ((resting.get(model) ?? 0) > now()) continue;
        const answer = await ask(model, system, user, json, !!living && !visualModel(input.command?.goal.visual), signal);
        if ('busyFor' in answer) {
          resting.set(model, now() + answer.busyFor * 1000);
          continue;
        }
        if ('invalid' in answer) {
          last = new ClientError('The tutor returned an invalid teaching action. Your work is intact. Try again.', 502);
          continue;
        }
        report?.('composing');
        try {
          const lesson = finishLesson(
            input,
            tidy(input.task, answer.text, living ? input.command?.goal.visual : undefined),
            { requested, reported: answer.reported },
            report,
          );
          if (!promised || plain || ('reply' in lesson && delivers(lesson.reply?.scene, input.command?.goal.visual))) return lesson;
          plain = lesson;
        } catch (e) {
          if (!(e instanceof ClientError) || e.status !== 502) throw e;
          last = e;
        }
      }
      if (plain) return plain;
      throw (
        last ??
        new ClientError(
          'The free AI model is busy right now. Try again in a minute, or use Fractions and the prepared lessons.',
          429,
          'busy-ai',
        )
      );
    },
  };
}
