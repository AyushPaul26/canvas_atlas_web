// The rules of the mistake memory, shared by the browser (a learner on this device) and the server (a class student):
// when a wrong answer is a new mistake or an old one again, when a mistake is mastered, and which ones matter now.
import { MOST_MISTAKES, type Mistake, type Practice } from '../../../protocol/src/mistakes.ts';
import type { MisconceptionId } from './misconceptions.ts';

/** Right answers in a row, not counting ones just shown, that retire a mistake. */
export const MASTERY_STREAK = 2;

const COMMON = new Set(
  'about after also and are because been before between both can does down for from gets goes has have how into its just like make makes more most not only other out over same some than that the their them then there these they thing think this through use used uses very was what when where which while will with you your'.split(' '),
);
/** The words that carry meaning, with plural endings removed, in any alphabet. */
export function keywords(text: string) {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
      // Numbers count however short: World War 1 is not World War 2.
      .filter((w) => (w.length > 2 || /\p{N}/u.test(w)) && !COMMON.has(w))
      .map((w) => w.replace(/(?:ies|es|s)$/, (end) => (w.length - end.length < 3 ? end : end === 'ies' ? 'y' : ''))),
  );
}
function overlap(a: Set<string>, b: Set<string>) {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n;
}
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** Two wordings of one belief: a model never writes it twice in the same words. */
function sameBelief(m: Mistake, p: Practice) {
  if (!p.belief) return false;
  if (plain(m.belief) === plain(p.belief)) return true;
  const a = keywords(m.belief),
    b = keywords(p.belief);
  const close = overlap(a, b) / Math.max(1, Math.min(a.size, b.size));
  return Math.min(a.size, b.size) >= 2 && close >= (plain(m.concept) === plain(p.concept) ? 0.67 : 0.85);
}

/**
 * Whether a wrong answer shows the mistake its question was aimed at. A question can catch another wrong idea than the
 * one it was written for, and that one must not be counted against the student twice.
 */
export function showsMistake(m: Pick<Mistake, 'belief'>, p: Pick<Practice, 'belief'>) {
  if (!p.belief || plain(m.belief) === plain(p.belief)) return true;
  const a = keywords(m.belief),
    b = keywords(p.belief);
  return overlap(a, b) / Math.max(1, Math.min(a.size, b.size)) >= 0.5;
}

/**
 * Whether a right answer in the student's own words repairs this mistake: the question was about it, and the answer
 * uses words that are in what is true but not in what they used to believe ("carbon dioxide", not "oxygen").
 */
export function repairsMistake(m: Mistake, question: string, said: string) {
  const old = keywords(m.belief);
  const telling = new Set([...keywords(m.fix)].filter((w) => !old.has(w)));
  const answer = keywords(said);
  return (
    overlap(keywords(question), keywords(m.concept + ' ' + m.belief + ' ' + m.fix)) >= 1 &&
    telling.size > 0 &&
    overlap(telling, answer) >= Math.min(2, telling.size)
  );
}

export type Outcome = 'new' | 'again' | 'progress' | 'mastered' | 'none';
/**
 * What one answer changes. The list is returned new; entries keep any extra fields their owner stores on them.
 * Only an answer to a question aimed at a mistake counts toward mastering it: being right about something else in the
 * same lesson shows nothing about it.
 */
export function practise<M extends Mistake>(
  list: M[],
  p: Practice,
  today: string,
  newId: () => string,
): { list: M[]; outcome: Outcome; mistake?: M } {
  let at = p.target ? list.findIndex((m) => m.id === p.target && (p.correct || showsMistake(m, p))) : -1;
  if (at < 0 && !p.correct) at = list.findIndex((m) => sameBelief(m, p));
  const known = list[at];
  const put = (m: M) => list.map((x, i) => (i === at ? m : x));
  if (p.correct) {
    if (!known || known.status !== 'open' || p.assisted) return { list, outcome: 'none', mistake: known };
    const streak = known.streak + 1;
    const mastered = streak >= MASTERY_STREAK;
    const mistake = {
      ...known,
      streak,
      last: today,
      ...(mastered ? { status: 'mastered' as const, mastered: today } : {}),
    };
    return { list: put(mistake), outcome: mastered ? 'mastered' : 'progress', mistake };
  }
  if (known) {
    // Made again, also after it was mastered: it is open once more.
    const { mastered: _, ...rest } = known;
    const mistake = {
      ...rest,
      status: 'open',
      wrong: known.wrong + 1,
      streak: 0,
      last: today,
      said: p.said.slice(0, 300),
      ...(p.check ? { check: p.check } : {}),
    } as M;
    return { list: put(mistake), outcome: 'again', mistake };
  }
  // Without a belief there is nothing to teach from, so nothing is claimed about the student.
  if (!p.belief || !p.fix) return { list, outcome: 'none' };
  const mistake = {
    id: newId(),
    topic: p.topic,
    concept: p.concept,
    belief: p.belief,
    fix: p.fix,
    status: 'open',
    first: today,
    last: today,
    wrong: 1,
    streak: 0,
    asked: p.question,
    said: p.said.slice(0, 300),
    ...(p.check ? { check: p.check } : {}),
  } as M;
  return { list: trimmed([mistake, ...list]), outcome: 'new', mistake };
}
function trimmed<M extends Mistake>(list: M[]) {
  if (list.length <= MOST_MISTAKES) return list;
  const drop = [...list].sort(
    (a, b) => Number(a.status === 'open') - Number(b.status === 'open') || a.last.localeCompare(b.last),
  )[0];
  return list.filter((m) => m !== drop);
}

/** The open mistakes that matter for what is being learned now: closest in meaning first, then the most repeated. */
export function relevant<M extends Mistake>(list: M[], cue: string, most = 4): M[] {
  const wanted = keywords(cue);
  return list
    .filter((m) => m.status === 'open')
    .map((m) => ({
      m,
      near:
        2 * overlap(wanted, keywords(m.concept + ' ' + m.topic)) + overlap(wanted, keywords(m.belief + ' ' + m.fix)),
    }))
    .filter((x) => x.near > 0)
    .sort((a, b) => b.near - a.near || b.m.wrong - a.m.wrong || b.m.last.localeCompare(a.m.last))
    .slice(0, most)
    .map((x) => x.m);
}
/** Remembered mistakes as the AI reads them. */
export const forTutor = (list: Mistake[]) =>
  list.map((m) => ({ id: m.id, topic: m.topic, concept: m.concept, believed: m.belief, true: m.fix, times: m.wrong }));

/** Two copies of one list (another tab, or work recovered after a crash): the later state of each mistake wins. */
export function joinMistakes(a: Mistake[] = [], b: Mistake[] = []) {
  const all = new Map(a.map((m) => [m.id, m]));
  for (const m of b) {
    const other = all.get(m.id);
    if (!other || m.last > other.last || (m.last === other.last && m.wrong + m.streak > other.wrong + other.streak))
      all.set(m.id, m);
  }
  return [...all.values()].sort((x, y) => y.last.localeCompare(x.last)).slice(0, MOST_MISTAKES);
}

/** How the misconceptions that the maths rules recognise read in the list of mistakes. */
export const RULE_MISTAKES: Record<MisconceptionId, { topic: string; concept: string; belief: string; fix: string }> = {
  'fractions.add-denominators': {
    topic: 'Fractions',
    concept: 'Adding fractions',
    belief: 'To add fractions, add the tops and add the bottoms.',
    fix: 'The bottom number only names the size of the pieces. Make the pieces the same size, then add the tops.',
  },
  'fractions.add-numerators-only': {
    topic: 'Fractions',
    concept: 'Same-size pieces',
    belief: 'You can add the tops and keep one of the bottoms.',
    fix: 'Pieces of different sizes cannot be counted together. Cut them to the same size first.',
  },
  'fractions.unscaled-numerators': {
    topic: 'Fractions',
    concept: 'Common denominators',
    belief: 'Only the bottom number changes when you find a common denominator.',
    fix: 'When the pieces get smaller there are more of them, so the top changes by the same factor.',
  },
  'fractions.multiply-instead': {
    topic: 'Fractions',
    concept: 'Adding or multiplying',
    belief: 'Adding fractions means multiplying across.',
    fix: 'Adding joins the pieces: make them the same size and count them.',
  },
  'square-roots.halving': {
    topic: 'Square roots',
    concept: 'Side of a square',
    belief: 'The side of a square is half of its area.',
    fix: 'The side is the number that, multiplied by itself, gives the area.',
  },
};
