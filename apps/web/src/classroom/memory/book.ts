// One list of mistakes for whoever is learning. A chosen student's list lives in their class memory (and Geniffy); the
// device's own learner has theirs in the library, saved and cleared together with the lessons.
import type { Goal } from '../../../../../packages/protocol/src/live-classroom';
import type { Mistake, Practice } from '../../../../../packages/protocol/src/mistakes';
import { diagnose, isMisconception, MISCONCEPTIONS, topicOf } from '../../../../../packages/teacher/src/live/misconceptions';
import { MASTERY_STREAK, practise, relevant, RULE_MISTAKES, type Outcome } from '../../../../../packages/teacher/src/live/mistakes';
import { request } from '../store';
import { learner, loadClass, memoryNow, note, remember } from './classApi';

type Local = { read: () => Mistake[]; write: (list: Mistake[]) => void };
let local: Local = { read: () => [], write: () => {} };
/** The library's list, given once by the page that holds the library. */
export const bindLibrary = (source: Local) => {
  local = source;
};

/** The learner's list as it is now. */
export function mistakesNow(): Mistake[] {
  const info = memoryNow().info;
  return info?.enabled && info.current ? (info.mistakes ?? []) : local.read();
}
/** The open mistakes that matter for a topic. */
export const mistakesAbout = (cue: string, most?: number) => relevant(mistakesNow(), cue, most);

export type Remembered = { outcome: Outcome; mistake?: Mistake };
const fit = (s: string | undefined, n: number) => s?.replace(/\s+/g, ' ').trim().slice(0, n) || undefined;

/** Saves one answer and what it shows. Never throws: the game and the lesson go on without memory. */
export async function savePractice(given: Practice): Promise<Remembered> {
  const p: Practice = {
    ...given,
    topic: fit(given.topic, 120) ?? 'Lesson',
    concept: fit(given.concept, 120) ?? 'This idea',
    question: fit(given.question, 240) ?? 'A question from the lesson',
    said: fit(given.said, 500) ?? '—',
    belief: fit(given.belief, 240),
    fix: fit(given.fix, 240),
  };
  let done: Remembered;
  if (learner()) {
    try {
      done = await request<Remembered>('memory/practice', p);
      // Waited for, so the next question already sees the change.
      if (done.outcome !== 'none') await loadClass();
    } catch (e) {
      note('error', (e as Error).message);
      return { outcome: 'none' };
    }
  } else {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const { list, outcome, mistake } = practise(local.read(), p, today, () => crypto.randomUUID().slice(0, 13));
    if (outcome !== 'none') local.write(list);
    done = { outcome, mistake };
  }
  const m = done.mistake;
  if (m && done.outcome !== 'none')
    note(
      done.outcome === 'mastered' ? 'mastered' : done.outcome === 'progress' ? 'saved' : 'noticed',
      done.outcome === 'mastered'
        ? 'Mastered: ' + m.concept + '. It will stop coming up.'
        : done.outcome === 'progress'
          ? 'Getting there: ' + m.concept + ' (' + m.streak + ' of ' + MASTERY_STREAK + ' right).'
          : 'Atlas will remember this: ' + m.concept + '.',
    );
  else if (learner()) note('saved', 'Saved this answer (' + (p.correct ? 'right' : 'not yet right') + ').');
  return done;
}

/** An answer to a step the maths rules can grade: they name the misconception, for a student and for this device alike. */
export async function saveAnswer(a: { goal: Goal; question?: string; answer: string; verdict: string; variable: number; topic: string; assisted: boolean }) {
  if (learner()) {
    const { goal, question, answer, verdict, variable } = a;
    return remember({ goal, question, answer, verdict, variable });
  }
  const found = diagnose(a.goal, { variable: a.variable }, a.answer);
  const base = { topic: a.topic, concept: a.goal.title, question: a.question || a.goal.objective, said: a.answer, assisted: a.assisted };
  if (found) {
    const { topic, concept, belief, fix } = RULE_MISTAKES[found];
    await savePractice({ ...base, topic, concept, belief, fix, correct: false });
  } else if (a.verdict === 'correct') {
    // As in the class memory: a right answer in the topic counts toward every open mistake the rules know there.
    const topic = topicOf(a.goal);
    for (const [id, m] of Object.entries(RULE_MISTAKES)) {
      if (!isMisconception(id) || MISCONCEPTIONS[id].topic !== topic) continue;
      const held = local.read().find((x) => x.status === 'open' && x.belief === m.belief);
      if (held) await savePractice({ ...base, correct: true, target: held.id });
    }
  }
}
