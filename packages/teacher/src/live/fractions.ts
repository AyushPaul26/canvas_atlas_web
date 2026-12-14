// Adding two fractions, and the misconceptions students actually show while doing it. Pure functions, used by the
// browser (guided practice), the server (grading and memory) and the tests.
import { spokenNumbers } from './numbers.ts';

/** a/b + c/d */
export type FractionProblem = readonly [a: number, b: number, c: number, d: number];
export type Fraction = readonly [numerator: number, denominator: number];

/** The goal `value` of a fraction goal is a position in this list, from 1. */
export const FRACTION_PROBLEMS: readonly FractionProblem[] = [
  [1, 2, 1, 3], // 1 → 5/6. Adding the denominators gives 2/5.
  [1, 4, 1, 4], // 2 → 1/2. Adding the denominators gives 2/8, which is still one quarter.
  [1, 3, 1, 6], // 3 → 1/2.
  [1, 2, 1, 4], // 4 → 3/4.
  [2, 5, 1, 5], // 5 → 3/5.
  [1, 2, 1, 2], // 6 → 1. Adding the denominators gives 2/4, which is still one half.
  [3, 8, 1, 4], // 7 → 5/8.
  [1, 3, 1, 3], // 8 → 2/3.
];
export const problemFor = (value: number): FractionProblem =>
  FRACTION_PROBLEMS[(Math.max(1, Math.round(value)) - 1) % FRACTION_PROBLEMS.length];

const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : Math.abs(x));
export const lcm = (x: number, y: number) => (x / gcd(x, y)) * y;
export const simplify = ([n, d]: Fraction): Fraction => {
  const g = gcd(n, d) || 1;
  return [n / g, d / g];
};
export const sumOf = ([a, b, c, d]: FractionProblem): Fraction => simplify([a * d + c * b, b * d]);
export const same = ([n1, d1]: Fraction, [n2, d2]: Fraction) => n1 * d2 === n2 * d1;
export const show = ([n, d]: Fraction) => (d === 1 ? String(n) : n + '/' + d);
export const question = ([a, b, c, d]: FractionProblem) => a + '/' + b + ' + ' + c + '/' + d;

const PART: Record<string, number> = {
  half: 2,
  halves: 2,
  third: 3,
  thirds: 3,
  quarter: 4,
  quarters: 4,
  fourth: 4,
  fourths: 4,
  fifth: 5,
  fifths: 5,
  sixth: 6,
  sixths: 6,
  seventh: 7,
  sevenths: 7,
  eighth: 8,
  eighths: 8,
  ninth: 9,
  ninths: 9,
  tenth: 10,
  tenths: 10,
  twelfth: 12,
  twelfths: 12,
};
const PARTS = Object.keys(PART)
  .sort((x, y) => y.length - x.length)
  .join('|');
/** Spoken fractions become written ones once numbers are digits: "5 sixths" → "5/6", "a half" → "1/2", "5 over 6". */
export function writtenFractions(text: string) {
  return text
    .replace(
      new RegExp('\\b(\\d+)[\\s-]+(' + PARTS + ')\\b', 'gi'),
      (_, n: string, part: string) => n + '/' + PART[part.toLowerCase()],
    )
    .replace(new RegExp('\\ba\\s+(' + PARTS + ')\\b', 'gi'), (_, part: string) => '1/' + PART[part.toLowerCase()])
    .replace(/\b(\d+)\s+over\s+(\d+)\b/gi, '$1/$2')
    .replace(/\b(\d+)\s+wholes?\b/gi, '$1')
    .replace(/\ba\s+whole\b/gi, '1');
}

export type FractionMisconception =
  | 'fractions.add-denominators'
  | 'fractions.add-numerators-only'
  | 'fractions.unscaled-numerators'
  | 'fractions.multiply-instead';
export type FractionCheck = {
  status: 'correct' | 'retry' | 'unclear';
  /** The value the student stated, when one could be read. */
  answer?: Fraction;
  misconception?: FractionMisconception;
};

const NUMBER = '(\\d+)(?:\\s*\\/\\s*(\\d+))?';
/**
 * The value a student states. A leading value ("2/5 because…", "it's 5/6") wins; otherwise the value after the last
 * "=" ("1/2 + 1/3 = 2/5"), otherwise the first value. An expression such as "1/2 + 1/3" is not a stated value.
 */
export function statedFraction(text: string): Fraction | undefined {
  const t = writtenFractions(spokenNumbers(text.toLowerCase())).replace(/÷/g, '/');
  const lead = new RegExp(
    "^\\s*(?:so\\s+|=\\s*)?(?:(?:i think|i got|i get|my answer is|the answer is|answer:?|it(?:'s| is)|its)\\s+)*" +
      NUMBER +
      '(?!\\s*[\\d/+\\-x×*])',
  ).exec(t);
  const last = t.includes('=') ? new RegExp('=\\s*' + NUMBER + '(?![\\d/])').exec(t.slice(t.lastIndexOf('='))) : null;
  const first = new RegExp(NUMBER).exec(t);
  const m = lead ?? last ?? first;
  if (!m) return undefined;
  const n = Number(m[1]),
    d = m[2] === undefined ? 1 : Number(m[2]);
  return d > 0 ? [n, d] : undefined;
}

/** Grades an answer to a/b + c/d and names the misconception behind a wrong one, when it is a known one. */
export function checkFraction(problem: FractionProblem, text: string): FractionCheck {
  const [a, b, c, d] = problem;
  if (!text.trim() || /\?|\b(?:maybe|not sure|unsure|don'?t know|no idea)\b/i.test(text)) return { status: 'unclear' };
  const answer = statedFraction(text);
  if (!answer) return { status: 'unclear' };
  const [n, k] = answer;
  if (same(answer, sumOf(problem))) return { status: 'correct', answer };
  const misconception: FractionMisconception | undefined =
    (n === a + c && k === b + d) || same(answer, [a + c, b + d])
      ? 'fractions.add-denominators'
      : b !== d && n === a + c && (k === b || k === d)
        ? 'fractions.add-numerators-only'
        : n === a + c && k === lcm(b, d) && lcm(b, d) !== b + d
          ? 'fractions.unscaled-numerators'
          : same(answer, [a * c, b * d])
            ? 'fractions.multiply-instead'
            : undefined;
  return { status: 'retry', answer, misconception };
}

/** Whether the correct sum appears anywhere in the text, so a model may never mark the answer wrong. */
export function statesSum(problem: FractionProblem, text: string) {
  const t = writtenFractions(spokenNumbers(text.toLowerCase()));
  const total = sumOf(problem);
  return (
    [...t.matchAll(/(\d+)\s*\/\s*(\d+)/g)].some((m) => Number(m[2]) > 0 && same([Number(m[1]), Number(m[2])], total)) ||
    (total[1] === 1 && new RegExp('(?<![\\d/])' + total[0] + '(?![\\d/])').test(t))
  );
}
