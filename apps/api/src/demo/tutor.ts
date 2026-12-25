// AI lessons for the public live demo, written by open models on Groq with the demo's own key, so visitors need no
// account. The free tier allows about 100 requests a day and 8,000 tokens a minute per model, so requests go to the
// first model with room and move on to the next when one is busy. The key stays on this server.
import type { z } from 'zod';
import type { aiRequest } from '../../../../packages/protocol/src/classroom.ts';
import { ClientError } from '../repository.ts';
import { mistakeInstructions } from '../teaching/mistakes.ts';
import { finishLesson, lessonInput, lessonInstructions } from '../providers.ts';
import { delivers, sceneTurn, shorter } from './scenes.ts';
import { scenesRequested } from '../teaching/scene-instructions.ts';
import { visualModel } from '../../../../packages/protocol/src/visual-library.ts';
import { chosenArea } from '../../../../packages/teacher/src/live/plan-visuals.ts';
import type { Report } from '../teaching/stream.ts';
import { OUTLINE_RULES, TURN_FORMAT_RULES, tidyOutline, tidyStudy, tidyTurn } from './tidy.ts';

/** What the classroom shows as its one teaching model. The model that answered is reported with each lesson. */
export const DEMO_MODEL = { id: 'groq', name: 'Free open model (Groq)', image: false };
export const GROQ_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
const endpoint = 'https://api.groq.com/openai/v1/chat/completions';

export type Tutor = {
  generate(input: z.infer<typeof aiRequest>, signal: AbortSignal, report?: Report, memory?: string): Promise<unknown>;
};
type Fault = { busyFor: number } | { invalid: true };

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

export function groqTutor(
  key: string,
  options: {
    models?: string[];
    request?: typeof fetch;
    now?: () => number;
    log?: (line: string) => void;
    /** One line per answered request: the model, its tokens and time, never the content. */
    usage?: (line: string) => void;
  } = {},
): Tutor {
  const models = options.models?.length ? options.models : GROQ_MODELS;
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
      r = await request(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
        headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          max_completion_tokens: 4000,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
          ...tuning(model, drawing),
        }),
      });
    } catch (e) {
      signal.throwIfAborted();
      log('Groq could not be reached (' + model + '): ' + (e as Error).message);
      return { busyFor: 15 };
    }
    if (r.ok) {
      const body = (await r.json().catch(() => null)) as {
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
      if (!text?.trim() || choice?.finish_reason === 'length') return { invalid: true };
      return { text, reported: typeof body?.model === 'string' ? body.model.slice(0, 160) : model };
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
      for (const model of models) {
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
            { requested: DEMO_MODEL.id, reported: answer.reported },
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
