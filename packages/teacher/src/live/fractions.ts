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

// A student rarely writes only the answer: the question asks how they got it. So the text is read as a list of values,
// each with what comes before and after it, and the one the student concludes with is graded, not the first one seen.
type Value = { at: number; end: number; value: Fraction; whole: boolean; places?: number };
const JOIN = /^\s*(?:\+|plus|and|&|with)\s*(?:an?\s+|the\s+)?$/;
const LIST = /^\s*,\s*$/;

function normal(text: string) {
  return (
    writtenFractions(spokenNumbers(text.toLowerCase()))
      .replace(/÷/g, '/')
      .replace(/’/g, "'")
      .replace(/\b(\d+)\s+(?:out\s+of|by)\s+(\d+)\b/g, '$1/$2')
      // "half is 3/6", "one and a half": a part named on its own.
      .replace(/(?<![\d/]\s*)\b(half|third|quarter|sixth|eighth)\b/g, (_, part: string) => '1/' + PART[part])
      .replace(/(\d)\s*\/\s*(\d)/g, '$1/$2')
  );
}
/** Every value in the text, in order. A mixed number (1 1/2) is one value; decimals and percentages are fractions. */
function valuesIn(t: string): Value[] {
  const found: Value[] = [];
  const pattern = /(?<![\d./])(?:([1-3])\s+(?:and\s+)?(\d+)\/(\d+)|(\d+)\/(\d+)|(\d*\.\d+|\d+)(\s*%|\s*per\s?cent\b)?)(?![\d/]|\.\d)/g;
  for (const m of t.matchAll(pattern)) {
    let value: Fraction,
      whole = false,
      places: number | undefined;
    if (m[1] && Number(m[2]) < Number(m[3])) value = [Number(m[1]) * Number(m[3]) + Number(m[2]), Number(m[3])];
    else if (m[1]) continue;
    else if (m[4]) value = [Number(m[4]), Number(m[5])];
    else {
      const decimals = m[6].split('.')[1]?.length ?? 0;
      whole = !decimals && !m[7];
      value = [Number(m[6].replace('.', '')), 10 ** decimals * (m[7] ? 100 : 1)];
      if (!whole) {
        places = decimals + (m[7] ? 2 : 0);
        value = simplify(value);
      }
    }
    if (value[1] > 0) found.push({ at: m.index, end: m.index + m[0].length, value, whole, places });
  }
  return found;
}
const REASON = /^[\s,.;:!-]*(?:because|since|as\b|cause\b|cuz\b|when\b|by\b|if\b|not\b|instead|rather|of\s+(?:the|a|it)\b|is\s+(?:the|my|what)\b)/;
const NEGATED = /(?:\bnot|n't|instead of|rather than)\s+(?:be\s+|equal\s+(?:to\s+)?)?(?:an?\s+|the\s+)?$/;
const STATES = "(?:=|\\bequals?|\\bis|\\bare|'s|\\bmakes?|\\bgives?|\\bbecomes?)(?:\\s+(?:equal\\s+to|about|just|only|me|us|you))?\\s*$";
// "so", "I got", "the answer is": what follows is the student's conclusion.
const CONCLUDES = new RegExp(
  '(?:\\b(?:so|therefore|hence|then|got|gets?|getting|have|total(?:\\s+of)?|altogether|in all|answer)\\b|=>|→)' +
    "[\\s,:]*(?:(?:i|we|you|it|that|this|they|the|my|final|answer|sum|total|altogether|together|must|should|would|be|have|get|got|think|say)\\b\\s*)*" +
    "(?:=|is|are|'s|equals?|makes?|gives?|will be|would be)?\\s*$",
);
const LEADS = /^\s*(?:(?:so|ok(?:ay)?|well|um+|=|i think|i say|i'd say|i got|i get|my answer(?: is)?|the answer(?: is)?|answer:?|it(?:'s| is| equals)|its|that(?:'s| is))[\s,:]*)*$/;

function stated(text: string): Value | undefined {
  const t = normal(text);
  const all = valuesIn(t);
  if (!all.length) return undefined;
  const before = (i: number) => t.slice(i ? all[i - 1].end : 0, all[i].at);
  const after = (i: number) => t.slice(all[i].end, all[i + 1]?.at ?? t.length);
  // Part of a sum ("3/6 + 2/6") or of a list ("3/6, 2/6, 5/6"), or a fraction being rewritten ("1/2 is 3/6").
  const summed = (i: number) => i > 0 && JOIN.test(before(i));
  // "1/3 is 2/6", "2/2 = 1": the same value written another way.
  const restates = (i: number) =>
    i > 0 && new RegExp('^\\s*' + STATES).test(before(i)) && same(all[i - 1].value, all[i].value);
  const operands: boolean[] = [];
  // A value that restates an operand is still that operand: in "and a third is 2/6", 2/6 is being added, not concluded.
  const operand = (i: number): boolean =>
    (operands[i] ??=
      summed(i) ||
      (i + 1 < all.length && (JOIN.test(after(i)) || LIST.test(after(i)))) ||
      /^\s*(?:[-x×*+]|times\b|minus\b)/.test(after(i)) ||
      /(?:[-x×*]|\btimes|\bminus)\s*$/.test(before(i)) ||
      (restates(i) && operand(i - 1)));
  const rewritten = (i: number) => i + 1 < all.length && new RegExp('^\\s*' + STATES).test(after(i));
  const fits = (i: number) => !operand(i) && !rewritten(i) && !NEGATED.test(before(i));
  const usable = all.map((v, i) => ({ v, i })).filter(({ i }) => fits(i));
  // Whole numbers are usually piece counts ("cut into 6"). They are the answer only when no fraction could be.
  const fractions = usable.filter(({ v }) => !v.whole);
  const leads = !!usable.length && usable[0].i === 0 && LEADS.test(before(0));
  const first = usable[0];
  if (leads && (!first.v.whole || first.v.value[0] <= 2 || !fractions.length)) {
    const rest = after(0);
    if ((all.length === 1 && !/^\s*(?:pieces?|parts?|is\s+the\s+(?:common|denominator|bottom))/.test(rest)) || REASON.test(rest))
      if (!/^\s*is\s+the\s+(?:common|same|bottom|denominator|lowest|least)/.test(rest)) return first.v;
  }
  const pool = fractions.length ? usable.filter(({ v }) => !v.whole || v.value[0] <= 2) : usable;
  const strong = pool.filter(
    ({ i }) => CONCLUDES.test(before(i)) || (summed(i - 1) && new RegExp('^\\s*(?:,\\s*)?(?:that\\s+|which\\s+|it\\s+)?' + STATES).test(before(i))),
  );
  if (strong.length) return strong.at(-1)!.v;
  if (leads && !first.v.whole) return first.v;
  // "2/2 = 1": a whole number that simplifies the fraction before it is the conclusion, not a piece count.
  const simplified = usable.filter(({ v, i }) => v.whole && restates(i));
  if (simplified.length) return simplified.at(-1)!.v;
  const weak = pool.filter(({ v, i }) => !v.whole && new RegExp(STATES).test(before(i)));
  if (weak.length) return weak.at(-1)!.v;
  const different = fractions.filter(({ v }, k) => !k || !same(v.value, fractions[0].v.value));
  if (different.length === 1) return different[0].v;
  return !fractions.length && usable.length === 1 && all.length === 1 ? usable[0].v : undefined;
}
/** The value a student concludes with, or undefined when the text does not settle on one. */
export function statedFraction(text: string): Fraction | undefined {
  return stated(text)?.value;
}
/** Whether a value is the sum. A decimal rounded to two places or more counts: 0.83 for 5/6. */
function isTotal(v: Value, total: Fraction) {
  if (same(v.value, total)) return true;
  if (!v.places || v.places < 2) return false;
  const step = 10 ** -v.places;
  return Math.abs(v.value[0] / v.value[1] - total[0] / total[1]) < step;
}

/** Grades an answer to a/b + c/d and names the misconception behind a wrong one, when it is a known one. */
export function checkFraction(problem: FractionProblem, text: string): FractionCheck {
  const [a, b, c, d] = problem;
  if (!text.trim() || /\?|\b(?:maybe|not sure|unsure|don'?t know|no idea)\b/i.test(text)) return { status: 'unclear' };
  const found = stated(text);
  if (!found) return { status: 'unclear' };
  const answer = found.value;
  const [n, k] = answer;
  if (isTotal(found, sumOf(problem))) return { status: 'correct', answer: found.places ? sumOf(problem) : answer };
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
  const total = sumOf(problem);
  return valuesIn(normal(text)).some((v) => isTotal(v, total));
}
