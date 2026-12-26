import { studentWarning } from '../../../../../packages/protocol/src/student-safety.ts';
import { experimentNow } from './experiment-state';
import { flag } from '../flags';
import { stageReady } from '../visuals/stage-ready';
import { repairReply } from '../../../../../packages/teacher/src/live/scene-repair';
import { useEffect, useRef, useState } from 'react';
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import {
  commandSchema,
  modelUseSchema,
  type ModelUse,
  responseSchema,
  type Frame,
  type Input,
  type Reply,
} from '../../../../../packages/protocol/src/live-classroom';
import { commit, decide, frameFor, putFrame, markSeen } from '../../../../../packages/teacher/src/live/reducer';
import { isAside } from '../../../../../packages/teacher/src/live/activities';
import { heardPrefix } from '../../../../../packages/teacher/src/live/intent';
import { mark } from '../timing';
import { modelId } from './ModelPicker';
import { clipText, request, RequestError, speak, type TurnPhase } from '../store';
import { prefetchSpeech } from '../speech';
import { forTutor, repairsMistake } from '../../../../../packages/teacher/src/live/mistakes';
import { mistakesAbout, mistakesNow, saveAnswer, savePractice } from '../memory/book';
import type { PlayerProps } from '../Player';

export function useTeacher({ item, update, account, prefs }: PlayerProps) {
  const [phase, report] = useState<TurnPhase | 'connecting' | 'recovering'>('connecting');
  const [paused, setPaused] = useState(() => !!frameFor(item).reply);
  const [thinking, wait] = useState(false),
    [speaking, play] = useState(false),
    [preparing, prepare] = useState(false);
  const [issue, warn] = useState(''),
    [asideCue, setAsideCue] = useState(0);
  const current = useRef(item);
  const job = useRef<AbortController | undefined>(undefined);
  const audio = useRef<AbortController | undefined>(undefined);
  const offset = useRef(frameFor(item).seconds);
  const latest = useRef<{ event: Input; key: string; rev: number; choice: string } | undefined>(undefined);
  const [retry, offerRetry] = useState(false);
  // Where narration is now, and what the student had actually heard when they last interrupted.
  // `started` once the sentence is really being spoken (its audio may still be loading before); `estimateMs` when
  // there is no audio to measure (captions only). The scene board times its visuals from these.
  const position = useRef<
    { cue: number; seconds: number; duration: number; aside: boolean; started?: boolean; estimateMs?: number } | undefined
  >(undefined);
  // The closing question is being (or was last) spoken, after every sentence of the reply.
  const atQuestion = useRef(false);
  const heard = useRef<{ heardText: string; unheard: string; aside: boolean } | undefined>(undefined);
  // Latest settings, so a speed change applies to the very next sentence, and a request to hold the next reply.
  const settings = useRef(prefs);
  settings.current = prefs;
  const hold = useRef(false);
  // The live turn now on the wire, and a cancelled one the server may not have been told about yet.
  const inflight = useRef<{ key: string; lesson: string } | undefined>(undefined);
  const unsent = useRef<{ key: string; lesson: string } | undefined>(undefined);
  const live = item.mode === 'live';
  // Tell the server to forget a turn the student cancelled. If it had already committed the turn, the browser
  // (which discarded the reply) would otherwise stay one revision behind and every later turn would fail.
  // The turn stays in `unsent` until the server confirms, so a send that races the request settles it again
  // (forgetting twice is harmless).
  async function forget(turn: { key: string; lesson: string }) {
    unsent.current = turn;
    try {
      await request('lessons/' + turn.lesson + '/abandon', { key: turn.key });
      if (unsent.current === turn) unsent.current = undefined;
      return true;
    } catch {
      return false;
    }
  }
  function write(l: Lesson) {
    current.current = l;
    update(l);
  }
  function patch(p: Partial<Frame>) {
    write(putFrame(current.current, p));
  }
  function changeLesson(p: Partial<Lesson>) {
    write({ ...current.current, ...p, touched: Date.now() });
  }
  function pause() {
    if (audio.current && !audio.current.signal.aborted) setPaused(true);
    audio.current?.abort();
    if (!frameFor(current.current).aside && offset.current !== frameFor(current.current).seconds)
      patch({ seconds: offset.current });
    play(false);
    prepare(false);
  }
  function cancel() {
    hold.current = false;
    pause();
    const cancelled = job.current && !job.current.signal.aborted ? inflight.current : undefined;
    job.current?.abort();
    if (cancelled && account?.eventReplay) void forget(cancelled);
    wait(false);
    if (current.current.tutor?.pending) changeLesson({ tutor: { ...current.current.tutor, pending: undefined } });
  }
  async function narrate(reply: Reply, aside = false, begin = 0, seconds = 0) {
    // The student is hearing the rest now, so an earlier interruption record no longer applies.
    heard.current = undefined;
    if (!aside) atQuestion.current = false;
    const prefs = settings.current;
    audio.current?.abort();
    const ctl = new AbortController();
    audio.current = ctl;
    const signal = ctl.signal;
    play(true);
    setPaused(false);
    // Start preparing every remaining sentence (and the closing question) now, not one at a time.
    const asksAloud =
      !aside && reply.verdict !== 'correct' && !reply.cues.some((c) => c.say.includes(reply.question));
    prefetchSpeech(
      prefs.voice,
      [...reply.cues.slice(begin).map((c) => c.say), ...(asksAloud ? [reply.question] : [])],
      signal,
    );
    if (reply.scene?.model || reply.scene?.map) await stageReady(signal);
    for (let i = begin; i < reply.cues.length; i++) {
      if (signal.aborted) return;
      const cue = reply.cues[i];
      if (!aside) offset.current = i === begin ? seconds : 0;
      position.current = { cue: i, seconds: 0, duration: 0, aside };
      const show = () => {
        if (signal.aborted) return;
        const shown = markSeen(current.current, aside, i);
        if (aside) {
          setAsideCue(i);
          write(shown);
        } else write(putFrame(shown, { cue: i, seconds: offset.current }));
        if (position.current?.cue === i) position.current = { ...position.current, started: true };
        mark('draw.applied');
        prepare(false);
      };
      const captions = async () => {
        show();
        const length = Math.max(2200, cue.say.split(/\s+/).length * 360) / prefs.pace;
        position.current = { cue: i, seconds: 1, duration: 1, aside, started: true, estimateMs: length };
        await new Promise<void>((resolve) => {
          const id = setTimeout(resolve, length);
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(id);
              resolve();
            },
            { once: true },
          );
        });
      };
      if (prefs.voice.provider === 'off') await captions();
      else {
        try {
          prepare(true);
          await speak(prefs.voice, cue.say, prefs.pace, signal, show, aside ? 0 : offset.current, (v, d) => {
            if (!aside) offset.current = v;
            position.current = { cue: i, seconds: v, duration: d ?? 0, aside, started: true };
          });
        } catch (e) {
          if (signal.aborted) return;
          warn((e as Error).message);
          await captions();
        }
      }
    }
    if (
      !signal.aborted &&
      !aside &&
      prefs.voice.provider !== 'off' &&
      reply.verdict !== 'correct' &&
      !reply.cues.some((c) => c.say.includes(reply.question))
    ) {
      try {
        offset.current = 0;
        prepare(true);
        // Every sentence has been heard: an interruption from here resumes with the question, not the last sentence.
        atQuestion.current = true;
        await speak(prefs.voice, reply.question, prefs.pace, signal, () => prepare(false));
      } catch (e) {
        if (!signal.aborted) warn((e as Error).message);
      }
    }
    if (!signal.aborted) {
      audio.current = undefined;
      position.current = undefined;
      play(false);
      prepare(false);
      if (!aside) {
        offset.current = 0;
        patch({ seconds: 0 });
      }
    }
  }
  /** True from the moment a reply starts being voiced until it ends or is stopped. */
  function isSpeaking() {
    return !!audio.current && !audio.current.signal.aborted;
  }
  /** Stop at once because the student started talking, remembering exactly what they heard. */
  function interrupt() {
    const f = frameFor(current.current),
      r = f.aside ?? f.reply,
      p = position.current;
    if (r && p && isSpeaking()) {
      const say = r.cues[p.cue]?.say ?? '';
      const partial = heardPrefix(say, p.seconds, p.duration);
      heard.current = {
        aside: p.aside,
        heardText: [...r.cues.slice(0, p.cue).map((c) => c.say), partial].join(' ').trim().slice(-600),
        unheard: [say.slice(partial.length), ...r.cues.slice(p.cue + 1).map((c) => c.say)].join(' ').trim().slice(0, 400),
      };
    }
    pause();
  }
  function replay(fromStart = false) {
    const f = frameFor(current.current);
    const r = f.aside ?? f.reply;
    if (!r) return;
    warn('');
    if (!fromStart && !f.aside && atQuestion.current) return void narrate(r, false, r.cues.length, 0);
    void narrate(r, !!f.aside, fromStart ? 0 : f.aside ? asideCue : f.cue, fromStart ? 0 : f.seconds);
  }
  async function recover(l: Lesson, signal: AbortSignal) {
    const pending = l.tutor?.pending;
    if (!account?.eventReplay || !pending || pending.step !== l.plan.steps[l.index].id) return false;
    report('recovering');
    const saved = await request<{
      key: string;
      step: string;
      revision: number;
      reply: unknown;
      modelUse?: unknown;
    } | null>('lessons/' + l.id + '/events?after=' + pending.revision + '&key=' + pending.key, undefined, signal);
    if (
      signal.aborted ||
      !saved ||
      saved.step !== pending.step ||
      saved.key !== pending.key ||
      saved.revision !== pending.revision + 1 ||
      current.current.tutor?.revision !== pending.revision
    )
      return false;
    const reply = responseSchema.parse(repairReply(saved.reply));
    const aside = isAside(pending.event);
    // Like a reply that arrives normally: Resume starts the recovered reply from its beginning.
    if (aside) setAsideCue(0);
    else offset.current = 0;
    write(
      markSeen(
        commit(current.current, pending.event, reply, modelUseSchema.optional().parse(saved.modelUse)),
        aside,
        0,
      ),
    );
    setPaused(true);
    warn('Recovered the last response. Press Resume to hear it.');
    offerRetry(false);
    return true;
  }
  async function send(
    kind: Input['kind'],
    text = '',
    method: Input['method'] = 'typed',
    repeat = false,
    attempt = 0,
  ) {
    if (job.current && !job.current.signal.aborted) return;
    pause();
    warn('');
    offerRetry(false);
    const l = current.current,
      t = l.tutor!,
      s = l.plan.steps[l.index],
      f = frameFor(l);
    const event: Input = {
      kind: kind === 'continue' && !account?.liveEvents ? 'retry' : kind,
      text: text.trim().slice(0, 500),
      method,
    };
    if ((kind === 'answer' || kind === 'ask') && !event.text) return;
    const warning = studentWarning(event.text);
    if (warning) {
      warn(warning);
      return;
    }
    const key =
      repeat && latest.current?.rev === t.revision && latest.current.choice === prefs.ai
        ? latest.current.key
        : crypto.randomUUID();
    latest.current = { key, event, rev: t.revision, choice: prefs.ai };
    const ctl = new AbortController();
    job.current = ctl;
    report(account?.liveEvents ? 'connecting' : 'thinking');
    wait(true);
    mark('command.sent');
    const interruption = heard.current;
    heard.current = undefined;
    let again = false;
    try {
      let reply: Reply;
      let modelUse: ModelUse | undefined;
      if (live) {
        if (!account?.granted || !account.tutor)
          throw Error('Connect your ChatGPT plan in Settings to continue this lesson.');
        const requested = modelId(account, prefs.ai);
        const command = commandSchema.parse({
          key,
          lesson: l.id,
          revision: t.revision,
          step: s.id,
          goal: s.goal,
          event,
          frame: {
            reply: f.reply,
            aside: f.aside,
            focus: f.focus,
            rows: f.rows,
            variable: f.variable,
            helped: f.helped,
            repairs: f.repairs,
            success: f.success,
          },
        });
        const remembered = mistakesAbout([s.goal!.title, s.goal!.objective, l.plan.title, l.prompt].join(' '), 3);
        const context = {
          // First, so the server can read it even when a long context is cut: this board shows scenes.
          richBoard: flag('richBoard') || undefined,
          // The subject comes next, so the server sends only that subject's visuals.
          area: l.area,
          // Next, also before anything long: what this learner got wrong before that matters for this step.
          mistakes: remembered.length ? forTutor(remembered) : undefined,
          topic: l.prompt,
          language: prefs.language,
          level: prefs.level,
          roadmap: l.plan.steps.map((x) => [x.title, t.frames[x.id]?.success]),
          memory: t.memory,
          materialText: t.materialText,
          activeCue: f.cue,
          asideCue: f.aside ? asideCue : undefined,
          currentQuestion: f.reply?.question,
          interruption: f.original,
          // Set when the student talked over Atlas: they heard only heardBeforeInterruption.
          heardBeforeInterruption: interruption?.heardText,
          unheardAfterInterruption: interruption?.unheard,
          visibleMarks: (f.aside ?? f.reply)?.marks
            .filter((m) => m.cue <= (f.aside ? asideCue : f.cue))
            .map((m) => [m.id, m.label]),
          visibleShapes: (f.aside ?? f.reply)?.drawing
            ?.filter((m) => m.cue <= (f.aside ? asideCue : f.cue))
            .map((m) => [m.id, m.label]),
          // What is on the scene board, with kinds and places, so the next scene can keep the same ids for what
          // stays (it then glides instead of being redrawn).
          visibleObjects: (f.aside ?? f.reply)?.scene?.objects
            .filter((m) => m.cue <= (f.aside ? asideCue : f.cue))
            .map((m) => [m.id, m.label, m.kind, Math.round(m.x), Math.round(m.y)]),
          experiment: l.model,
          // The scene's graph or mechanics experiment as the student sees it now: slider values and readings.
          sceneExperiment: experimentNow(),
          pins: f.pins,
          origin: t.origin,
          recent: t.log.slice(-5).map((e) => ({
            student: e.event.text,
            teacher: e.reply.cues
              .slice(0, e.seen + 1)
              .map((c) => c.say)
              .join(' ')
              .slice(0, 320),
            check: e.reply.question,
            verdict: e.reply.verdict,
          })),
          material: clipText(l.source, s.goal!.objective, s.goal!.page ?? undefined).slice(0, 3200),
        };
        if (account.eventReplay)
          changeLesson({ tutor: { ...t, pending: { step: s.id, key, event, revision: t.revision } } });
        inflight.current = { key, lesson: l.id };
        const result = await request<{ reply: unknown; revision: number; key: string; modelUse?: unknown }>(
          'ai',
          {
            task: 'turn',
            prompt: event.text || kind,
            model: requested,
            command,
            context: JSON.stringify(context).slice(0, 15000),
          },
          ctl.signal,
          account.liveEvents
            ? (step) => {
                if (step === 'composing') mark('turn.composing');
                if (!ctl.signal.aborted) report(step);
              }
            : undefined,
        );
        mark('turn.result');
        modelUse = modelUseSchema.parse(result.modelUse ?? { requested });
        if (modelUse.requested !== requested) throw Error('The response did not match the chosen model.');
        if (result.key !== key || result.revision !== t.revision + 1)
          throw Error('Outdated teacher response. Reopen this lesson.');
        // The server has already repaired the scene; done here too, so a faulty scene from any server falls back to
        // the reply's drawing instead of stopping the lesson.
        reply = responseSchema.parse(repairReply(result.reply));
      } else reply = decide(s.goal!, f, event);
      if (ctl.signal.aborted || current.current.tutor!.revision !== t.revision) return;
      const aside = isAside(event);
      let next = commit(current.current, event, reply, modelUse);
      // Student memory: every answer is saved with the student's own words; the server finds the misconception.
      const open = ['open', 'earth'].includes(s.goal!.kind);
      if (event.kind === 'answer' && open && modelUse && ['retry', 'correct'].includes(reply.verdict)) {
        // An open question: the teacher names the belief behind a wrong answer, or the past mistake it was about.
        const known = mistakesNow().filter((m) => m.status === 'open');
        const asked = f.reply?.question || s.goal!.objective;
        // Not every model says so: a right answer in the words that were missing before is recognised here too.
        const target =
          known.find((m) => m.id === reply.recalled) ??
          (reply.verdict === 'correct'
            ? mistakesAbout([l.plan.title, asked].join(' '), 3).find((m) => repairsMistake(m, asked, event.text))
            : undefined);
        void savePractice({
          topic: l.plan.title,
          concept: reply.mistake?.concept ?? target?.concept ?? s.goal!.title,
          question: asked,
          said: event.text,
          correct: reply.verdict === 'correct',
          // Right only after a repair or a hint in this step: good, but not yet proof.
          assisted: f.repairs > 0 || f.helped,
          belief: reply.mistake?.believed,
          fix: reply.mistake?.fix,
          target: target?.id,
        });
      } else if (event.kind === 'answer')
        void saveAnswer({
          goal: s.goal!,
          question: f.reply?.question,
          answer: event.text,
          verdict: reply.verdict,
          variable: f.variable,
          topic: l.plan.title,
          assisted: f.repairs > 0 || f.helped,
        });
      if (!aside) offset.current = 0;
      else setAsideCue(0);
      next = markSeen(next, aside, 0);
      write(next);
      if (hold.current) {
        // The student said "pause" while Atlas was thinking: keep the reply on screen and wait for Resume.
        hold.current = false;
        setPaused(true);
      } else void narrate(reply, aside);
    } catch (e) {
      if (!ctl.signal.aborted && account?.eventReplay && e instanceof TypeError) {
        if (await recover(current.current, ctl.signal).catch(() => false)) return;
      }
      // A cancelled turn can still be finishing on the server ("busy"), or have committed before the cancel reached
      // it ("revision"). Settle it and send this turn again, a few times at most.
      if (!ctl.signal.aborted && e instanceof RequestError && e.status === 409 && attempt < 3) {
        const stale = unsent.current;
        const settled = e.code === 'busy' || (e.code === 'revision' && !!stale && (await forget(stale)));
        if (settled) {
          await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          if (!ctl.signal.aborted) {
            again = true;
            return;
          }
        }
      }
      if (!ctl.signal.aborted) {
        warn((e as Error).message);
        offerRetry(true);
      }
    } finally {
      if (job.current === ctl) {
        job.current = undefined;
        inflight.current = undefined;
        wait(false);
      }
      if (again) void send(kind, text, method, true, attempt + 1);
    }
  }
  function stopRequest() {
    cancel();
    if (!frameFor(current.current).reply) {
      warn('Teaching paused before the first response.');
      offerRetry(true);
    }
  }
  function repeat() {
    const event = latest.current?.event;
    if (event) void send(event.kind, event.text, event.method, true);
  }
  // The student has allowed credits in ChatGPT settings: the turn that was refused is sent again.
  const resend = useRef(() => {});
  resend.current = () => {
    if (retry) repeat();
  };
  useEffect(() => {
    const again = () => resend.current();
    window.addEventListener('atlas-plan-retry', again);
    return () => window.removeEventListener('atlas-plan-retry', again);
  }, []);
  useEffect(() => {
    const pending = current.current.tutor?.pending;
    if (pending && pending.step === current.current.plan.steps[current.current.index].id) {
      const ctl = new AbortController();
      job.current = ctl;
      wait(true);
      latest.current = { event: pending.event, key: pending.key, rev: pending.revision, choice: prefs.ai };
      void recover(current.current, ctl.signal)
        .catch(() => false)
        .then((ok) => {
          if (ctl.signal.aborted) return;
          if (!ok) {
            warn('Last response unconfirmed. Retry only if you want to send this turn again.');
            offerRetry(true);
          }
          wait(false);
          job.current = undefined;
        });
    } else if (!frameFor(current.current).reply) void send('start');
    const hide = () => {
      if (document.hidden) pause();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      job.current?.abort();
      audio.current?.abort();
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  return {
    live,
    issue,
    warn,
    thinking,
    preparing,
    phase,
    paused,
    speaking,
    pause,
    interrupt,
    isSpeaking,
    holdNext: () => {
      hold.current = true;
    },
    send,
    replay,
    retry,
    repeat,
    stopRequest,
    cancel,
    asideCue,
    write,
    patch,
    changeLesson,
    current,
    /** Where narration is now: the sentence and the position in its audio. */
    narration: () => position.current,
  };
}
