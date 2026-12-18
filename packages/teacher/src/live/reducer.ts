import {
  responseSchema,
  type Frame,
  type Goal,
  type Input,
  type ModelUse,
  type Reply,
  type Tutor,
} from '../../../protocol/src/live-classroom.ts';
import type { Lesson, Step, Plan } from '../../../protocol/src/classroom.ts';
import { activity, checkMath, initialFrame, isAside, statesAnswer, type TurnFrame } from './activities.ts';
import type { Outline } from '../../../protocol/src/live-classroom.ts';

export function asPlan(outline: Outline): Plan {
  // Version one library compatibility. These fields describe the goal only. No answer or script is created at planning time.
  return {
    title: outline.title,
    subject: outline.subject,
    reason: outline.reason,
    steps: outline.goals.map((goal, i): Step => ({
      goal,
      id: 'goal-' + (i + 1),
      title: goal.title,
      visual: goal.kind === 'earth' ? 'earth' : 'concept',
      n: 1,
      cues: [goal.objective, goal.evidence],
      extra: goal.objective,
      question: goal.objective,
      why: goal.evidence,
      answer: 'Pending assessment',
      hint: goal.evidence,
      options: [],
      labels: [],
      help: [['What should I show?', goal.evidence]],
    })),
  };
}
/** How many recent turns keep their scene in the lesson history. */
export const KEPT_SCENES = 12;
export const emptyTutor = (): Tutor => ({ version: 2, revision: 0, planVersion: 1, frames: {}, log: [] });
export function frameFor(item: Lesson) {
  const s = item.plan.steps[item.index];
  return item.tutor!.frames[s.id] ?? initialFrame(s.goal!);
}
export function putFrame(item: Lesson, patch: Partial<Frame>): Lesson {
  const id = item.plan.steps[item.index].id;
  return {
    ...item,
    touched: Date.now(),
    tutor: { ...item.tutor!, frames: { ...item.tutor!.frames, [id]: { ...frameFor(item), ...patch } } },
  };
}
export function decide(g: Goal, f: TurnFrame, event: Input, generated?: Reply): Reply {
  const tutor = generated ? responseSchema.parse(generated) : activity(g, f, event);
  if (isAside(event)) return { ...tutor, verdict: 'unassessed', assisted: event.kind !== 'ask' || tutor.assisted };
  const math = !['open', 'earth'].includes(g.kind);
  const baseline = math ? activity(g, f, event) : undefined;
  if (event.kind !== 'answer')
    return {
      ...tutor,
      question: generated && event.kind === 'continue' ? tutor.question : (baseline?.question ?? tutor.question),
      verdict: 'unassessed',
      action: tutor.action === 'advance' ? 'check' : tutor.action,
    };
  if (baseline) {
    const status = checkMath(g, f, event.text);
    // A model can assess a written explanation outside the local grammar, never override a known mathematical mismatch.
    const explanation =
      event.text.trim().split(/\s+/).length >= 4 &&
      /\p{L}/u.test(event.text) &&
      !/\?|\[|\b(guess|maybe|unsure)\b/i.test(event.text);
    const explicitSide = ['square', 'garden'].includes(g.kind) ? event.text.match(/^\s*(\d+)\b/) : null;
    const plausible = !explicitSide || Number(explicitSide[1]) === Math.sqrt(g.value);
    if (
      generated &&
      status === 'unclear' &&
      explanation &&
      plausible &&
      tutor.verdict === 'correct' &&
      (g.kind !== 'garden' || /\bm(?:et(?:er|re)s?)?\b/i.test(event.text))
    )
      return { ...tutor, action: 'advance' };
    // The model may also find a mistake the local grammar cannot parse, but never in an answer that states the expected result.
    if (
      generated &&
      status === 'unclear' &&
      explanation &&
      tutor.verdict === 'retry' &&
      !statesAnswer(g, f, event.text)
    )
      return {
        ...tutor,
        question: baseline.question,
        action: f.repairs >= 2 ? 'choice' : ['advance', 'check'].includes(tutor.action) ? 'demonstrate' : tutor.action,
      };
    if (
      tutor.verdict !== baseline.verdict ||
      (status === 'halved' && tutor.action !== 'demonstrate') ||
      baseline.action === 'choice'
    )
      return baseline;
    // Only the question comes from the local fallback. The student hears the model's cues, so the model's own
    // `assisted` flag says whether they were help; a local repair hint that was never shown must not count.
    tutor.question = baseline.question;
  }
  if (tutor.verdict === 'correct') return { ...tutor, action: 'advance' };
  if (f.repairs >= 2 && tutor.verdict === 'retry') return { ...tutor, action: 'choice' };
  if (tutor.verdict === 'unclear' || tutor.verdict === 'unassessed')
    return { ...tutor, action: 'clarify', verdict: 'unclear' };
  return { ...tutor, action: tutor.action === 'advance' ? 'check' : tutor.action };
}
export function boardChange(g: Goal, reply?: Reply): Pick<Frame, 'rows'> | Pick<Frame, 'variable'> | undefined {
  const rows = reply?.board?.rows;
  const value = reply?.board?.variable;
  if (g.kind === 'square' && rows && rows <= Math.sqrt(g.value) && g.value % rows === 0) return { rows };
  if (
    value !== undefined &&
    ((g.kind === 'parabola' && Math.abs(value) <= 9) ||
      (g.kind === 'equation' && value >= 0 && value <= g.value) ||
      (g.kind === 'estimate' && value >= 0 && value <= 12) ||
      (g.kind === 'fraction' && value >= 1 && value <= 12))
  )
    return { variable: value };
  return undefined;
}
export function commit(item: Lesson, event: Input, reply: Reply, modelUse?: ModelUse): Lesson {
  const step = item.plan.steps[item.index],
    id = step.id,
    g = step.goal!,
    f = frameFor(item),
    t = item.tutor!;
  const revision = t.revision + 1,
    side = isAside(event);
  const next = { ...f };
  const attempted = event.kind === 'answer',
    correct = attempted && reply.verdict === 'correct';
  const assessed = attempted && ['correct', 'retry'].includes(reply.verdict);
  if (side) {
    next.aside = reply;
    next.original = event.text;
    next.ask = '';
  } else {
    next.reply = reply;
    Object.assign(next, boardChange(g, reply));
    // A new board starts from its own control values; the student's changes belonged to the previous one.
    next.controls = undefined;
    next.cue = 0;
    next.seconds = 0;
    next.aside = undefined;
    next.ask = '';
    next.original = undefined;
    next.resume = false;
    if (attempted) {
      if (reply.verdict === 'retry') next.repairs = Math.min(99, f.repairs + 1);
      if (reply.verdict !== 'unclear') next.draft = '';
      if (g.kind === 'square' && checkMath(g, f, event.text) === 'halved' && g.value % 2 === 0) next.rows = 2;
      if (correct) {
        if (g.kind === 'square') next.rows = Math.sqrt(g.value);
        next.success = true;
        next.independent = !f.helped && !reply.assisted;
        next.skipped = false;
      }
      next.method = 'typed';
    }
  }
  if (!f.success) next.helped ||= reply.assisted;
  const updated = putFrame(item, next);
  const log = [
    ...t.log,
    {
      step: id,
      modelUse,
      revision,
      event,
      reply,
      rows: next.rows,
      focus: f.focus,
      helped: next.helped,
      at: Date.now(),
      seen: -1,
    },
  ]
    .slice(-100)
    // Scenes are the largest part of a turn. The latest ones are kept for review and notes; older turns keep their
    // words, and the step's own latest reply (in its frame) keeps its scene.
    .map((e, i, all) => (i < all.length - KEPT_SCENES && e.reply.scene ? { ...e, reply: { ...e.reply, scene: undefined } } : e));
  updated.tutor = { ...updated.tutor!, log, revision, pending: undefined };
  if (assessed)
    updated.attempts = {
      ...item.attempts,
      [id]: [
        ...(item.attempts[id] ?? []),
        { text: event.text.slice(0, 300), correct, hinted: next.helped, reason: reply.why.slice(0, 250) },
      ].slice(-60),
    };
  if (side)
    updated.chat = {
      ...item.chat,
      [id]: [
        ...(item.chat[id] ?? []),
        { q: event.text || event.kind, a: reply.cues.map((c) => c.say).join(' ') },
      ].slice(-50),
    };
  return updated;
}
export function markSeen(item: Lesson, aside: boolean, cue: number): Lesson {
  const t = item.tutor!;
  const last = t.log.findLast((e) => e.step === item.plan.steps[item.index].id && isAside(e.event) === aside);
  if (!last || last.seen >= cue) return item;
  return { ...item, tutor: { ...t, log: t.log.map((e) => (e === last ? { ...e, seen: cue } : e)) } };
}
