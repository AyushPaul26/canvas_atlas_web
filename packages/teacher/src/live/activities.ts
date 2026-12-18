import type { Goal, Outline, Frame, Input, Reply } from '../../../protocol/src/live-classroom.ts';
import type { Lesson } from '../../../protocol/src/classroom.ts';
import { nextAction } from './policy.ts';
import { spokenNumbers } from './numbers.ts';
import { checkFraction, lcm, problemFor, question as fractionQuestion, show, statesSum, sumOf } from './fractions.ts';

export { spokenNumbers };

export function pairs(area: number) {
  return Array.from({ length: Math.floor(Math.sqrt(area)) }, (_, i) => i + 1).filter((i) => area % i === 0);
}
export function initialFrame(goal: Goal): Frame {
  return {
    draft: '',
    ask: '',
    focus: '',
    rows: goal.kind === 'square' ? Math.sqrt(goal.value) : 1,
    variable: goal.kind === 'parabola' ? Math.min(9, goal.value) : goal.kind === 'fraction' ? 1 : 0,
    cue: 0,
    seconds: 0,
    helped: false,
    repairs: 0,
    success: false,
    independent: false,
    skipped: false,
    method: 'typed',
  };
}
// Equations this lesson does not teach: named laws, higher algebra and chemistry.
const OTHER_EQUATIONS =
  /\b(?:chemical|differential|maxwell\S*|wave|schr\S+dinger\S*|einstein\S*|navier\S*|bernoulli\S*|nuclear|ionic|redox|parametric|integral|field|lens|mirror|thermo\w*|simultaneous)\s+(?:\w+\s+)?equations?\b|\b(?:linear|boolean|abstract|modern|matrix|vector)\s+algebra\b|\b(?:reactants?|reactions?|chemical|chemistry|molecules?)\b|→/i;
const FORMULA = /\b(?:[A-Z][a-z]?\d+(?:[A-Z][a-z]?\d*)*|[A-Z][a-z]?(?:[A-Z][a-z]?\d*)+)\b/;
/** Whether a topic about equations or algebra is one the balancing lesson covers. */
export const simpleEquations = (s: string) => !OTHER_EQUATIONS.test(s) && !(/\bbalanc|\+/i.test(s) && FORMULA.test(s));
// The Earth lesson is about its two motions. Its layers, crust, air or Earth Day are other topics.
const EARTH_ELSEWHERE =
  /\bearth\s+day\b|\b(?:layers?|crust|mantle|core|atmosphere|magnet\w*|gravity|plates?|tectonic\w*|rocks?|soil|minerals?|climate|seasons?|oceans?|volcano\w*|fossils?|history|age|population|resources?)\b/i;
export const earthMotion = (s: string) => !EARTH_ELSEWHERE.test(s);
export function subjectFor(s: string) {
  // Whole words only, so "Geography", "balanced diet" or "Times Square" do not open a mathematics lesson.
  if (/^\s*earth\s*·/i.test(s)) return 'earth';
  if (/\b(?:earth(?!quakes?\b)|day and night|days and years|orbit of earth)\b/i.test(s) && earthMotion(s)) return 'earth';
  if (
    /^\s*(?:adding\s+)?fractions?\s*$|\b(?:add(?:ing)?|sum|plus)\b[^.?!]{0,30}\bfractions?\b|\bfractions?\b[^.?!]{0,30}\b(?:add(?:ing|ed)?|sum|plus)\b|\d+\s*\/\s*\d+\s*(?:\+|and|plus)\s*\d+\s*\/\s*\d+/i.test(
      s,
    ) ||
    // "Teach me fractions", "Help me with fractions", "Fractions for class 6".
    /^\s*(?:(?:please|can you|could you|i want to|i need to|let'?s)\s+)*(?:(?:teach|show|help|explain|tell|learn|learning|study|revise|practi[cs]e|start|do)\s+)?(?:(?:me|us)\s+)?(?:(?:with|about|on|to)\s+)?(?:(?:the\s+)?basics\s+of\s+|basic\s+|simple\s+)?fractions?(?:\s+(?:basics|practi[cs]e|please))?(?:\s*,?\s*(?:for|in)\s+(?:class|grade|year|std\.?)\s+\w+)?\s*[.!?]*\s*$/i.test(
      s,
    )
  )
    return 'fraction';
  if (/\bparabolas?\b|\bquadratics?\b|\bx\s*(?:[²^]|squared\b)/i.test(s)) return 'parabola';
  if (/\balgebra|\bequations?\b|\bx\s*\+/i.test(s) && simpleEquations(s)) return 'equation';
  if (
    /√|\bsquare[\s-]*roots?\b|\b(?:perfect\s+)?squares?\s+(?:numbers?|and\s+(?:square\s+)?roots?)\b|\bperfect\s+squares?\b|\btiles?\b|\barea of a square\b|^\s*squares?\s*$/i.test(
      s,
    )
  )
    return 'square';
  return '';
}
export function progress(lessons: Lesson[], concept: string) {
  const records = lessons.flatMap((l) =>
    l.plan.steps.flatMap((s) => {
      const f = l.tutor?.frames[s.id];
      if (!s.goal || !f || !l.tutor?.log.some((e) => e.step === s.id && e.event.kind === 'answer')) return [];
      const key = ['garden', 'estimate'].includes(s.goal.kind) ? 'square' : s.goal.kind;
      if (
        key !== concept &&
        !concept
          .toLowerCase()
          .split(/\W+/)
          .some((w) => w.length > 3 && (l.prompt + ' ' + s.title).toLowerCase().includes(w))
      )
        return [];
      return [
        {
          key,
          value: s.goal.value,
          label: s.title,
          independent: f.independent,
          transfer: s.goal.kind === 'garden' || s.goal.kind === 'estimate',
          correct: f.success,
          helped: f.helped,
          why: f.reply?.why,
          when: l.tutor.log.findLast((e) => e.step === s.id && e.event.kind === 'answer')!.at,
        },
      ];
    }),
  );
  return records.sort((a, b) => b.when - a.when);
}
/** What memory recalls about a student's open misconception, for a lesson that starts from it. */
export type Recall = {
  misconception: string;
  /** Short words for it, such as "Adds the denominators". */
  label: string;
  /** The question and the student's answer, such as "1/2 + 1/3" and "2/5". */
  problem?: string;
  answer?: string;
  /** The student's own words, quoted. */
  said?: string;
  /** When, such as "15 December". */
  when?: string;
};
const clip = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text);
// The problem (a position in FRACTION_PROBLEMS) that exposes each fraction misconception most clearly.
const TARGET: Record<string, number> = {
  'fractions.add-denominators': 2,
  'fractions.add-numerators-only': 4,
  'fractions.unscaled-numerators': 3,
  'fractions.multiply-instead': 6,
};
function fractionOutline(lessons: Lesson[], recall?: Recall): Outline {
  const goal = (value: number, title: string, objective: string, evidence: string): Goal => ({
    kind: 'fraction',
    value,
    title,
    objective: clip(objective, 180),
    evidence: clip(evidence, 180),
    minutes: 3,
  });
  const target = recall && TARGET[recall.misconception];
  if (recall && target) {
    const before = recall.problem && recall.answer ? recall.problem + ' = ' + recall.answer : '';
    const check = fractionQuestion(problemFor(target));
    return {
      title: 'Adding fractions',
      subject: 'Mathematics',
      reason: clip(
        'Atlas remembers' +
          (recall.when ? ' from ' + recall.when : '') +
          ': ' +
          (before ? 'you wrote ' + before : recall.label.toLowerCase()) +
          (recall.said ? ' and said “' + clip(recall.said, 90) + '”' : '') +
          '. Today starts with that idea.',
        300,
      ),
      goals: [
        goal(
          target,
          'Test last time’s idea',
          (before ? 'Last time you wrote ' + before + '. ' : 'Last time this idea tripped you up. ') +
            'Let’s test it: what is ' +
            check +
            '?',
          'Explain why the pieces must be the same size before adding.',
        ),
        goal(
          target === 3 ? 4 : 3,
          'Make the pieces match',
          'Add ' +
            fractionQuestion(problemFor(target === 3 ? 4 : 3)).replace(' + ', ' and ') +
            ' by cutting both strips into pieces of the same size.',
          'Show both fractions with the same bottom number before adding.',
        ),
        goal(
          1,
          'Back to the first question',
          'Add 1/2 and 1/3 again, now with matching pieces.',
          'Explain why the answer is more than one half.',
        ),
      ],
    };
  }
  const done = progress(lessons, 'fraction')[0];
  return {
    title: 'Adding fractions',
    subject: 'Mathematics',
    reason:
      done && !done.independent
        ? 'You needed more practice last time. Cut the strips until the pieces match, then add.'
        : 'Fractions can only be added when the pieces are the same size. Cut the strips until they match.',
    goals: [
      goal(
        1,
        'Add a half and a third',
        'Add 1/2 and 1/3 using fraction strips.',
        'Explain why the pieces must be the same size.',
      ),
      goal(
        4,
        'A half and a quarter',
        'Add 1/2 and 1/4 by cutting both strips into quarters.',
        'Show 1/2 as quarters before adding.',
      ),
      goal(
        7,
        'Eighths and quarters',
        'Add 3/8 and 1/4 without help.',
        'Explain the matching pieces in your own words.',
      ),
    ],
  };
}
export function guidedOutline(topic: string, lessons: Lesson[], recall?: Recall): Outline {
  const kind = subjectFor(topic);
  if (kind === 'fraction') return fractionOutline(lessons, recall);
  const goal = (kind: Goal['kind'], value: number, title: string, objective: string, evidence: string): Goal => ({
    kind,
    value,
    title,
    objective,
    evidence,
    minutes: 3,
  });
  if (kind === 'earth')
    return {
      title: 'Days and years',
      subject: 'Astronomy',
      reason: 'Try stopping one motion at a time. Watch the marked point and the path around the Sun.',
      goals: [
        goal(
          'earth',
          1,
          'Follow a place on Earth',
          'Find what carries the gold marker through light and shadow.',
          'Isolate one motion using the controls.',
        ),
        goal(
          'earth',
          2,
          'Trace a year',
          'Follow the centre of Earth around the Sun.',
          'Distinguish an orbit from a turn on the axis.',
        ),
        goal(
          'earth',
          3,
          'Predict a slower spin',
          'Change one motion while keeping the other unchanged.',
          'Predict how the length of a day changes.',
        ),
      ],
    };
  if (kind === 'equation' || kind === 'parabola') {
    return {
      title: kind === 'equation' ? 'Balancing equations' : 'When a graph meets zero',
      subject: 'Mathematics',
      reason: 'Make one change at a time. Predict what will happen, then test your idea on the board.',
      goals:
        kind === 'equation'
          ? [3, 4, 6].map((n, i) =>
              goal(
                'equation',
                n,
                ['Keep both sides equal', 'Change the balance', 'Check a new equation'][i],
                'Solve x + ' + n + ' = ' + (n * 2 + 2) + ' without changing the balance.',
                'Show the same subtraction on each side.',
              ),
            )
          : [4, 1, 9].map((n, i) =>
              goal(
                'parabola',
                n,
                ['Find the crossings', 'Make two roots meet', 'Look for missing roots'][i],
                'Explore y = x² − c. ' + ['Begin above zero for c.', 'Try c = 0.', 'Try a negative c.'][i],
                'Count the places where the curve crosses or touches the horizontal axis.',
              ),
            ),
    };
  }
  const last = progress(lessons, 'square')[0];
  const requested = Number(topic.match(/\b(?:4|9|16|25|36|49|64|81|100|121|144)\b/)?.[0]);
  const a = requested || (last ? (last.value === 64 ? 81 : 64) : 36);
  const square = goal(
    'square',
    a,
    'Find the missing side',
    'Build a square with ' + a + ' tiles.',
    'Explain why both edges have to match.',
  );
  const garden = goal(
    'garden',
    a === 49 ? 64 : 49,
    'Measure a square garden',
    'Use a new area to find the length of a fence.',
    'Explain your answer in metres without help.',
  );
  const challenge = goal(
    'estimate',
    50,
    'Estimate a square root',
    'Place √50 between two neighbouring whole numbers.',
    'Explain which square numbers bound 50.',
  );
  const ahead = last?.independent && last.transfer && !requested;
  return {
    title: 'Square roots',
    subject: 'Mathematics',
    reason: ahead
      ? 'You solved “' + last.label + '” independently. Start with an estimate, then check it with tiles.'
      : last && !last.independent
        ? 'You needed more practice with “' + last.label + '”. Try a different area before measuring the garden.'
        : 'Start with equal edges. Your reasoning will decide whether we explore rectangles or move straight to a new problem.',
    goals: ahead ? [challenge, square, garden] : [square, garden, challenge],
  };
}
function say(
  action: Reply['action'],
  lines: string[],
  question: string,
  why: string,
  verdict: Reply['verdict'] = 'unassessed',
  assisted = false,
): Reply {
  return {
    action,
    cues: lines.map((say) => ({ say })),
    question,
    why,
    verdict,
    assisted,
    marks: [],
  };
}
export function isAside(event: Input) {
  return ['ask', 'hint', 'example', 'simplify', 'deeper'].includes(event.kind);
}
/** Lower case, numbers as digits and operations as symbols. Spaces are kept so separate numbers stay separate. */
function normalise(raw: string) {
  return spokenNumbers(
    raw
      .toLowerCase()
      .replace(/\b(?:each|every) one\b/g, 'each')
      .replace(/\bone (side|edge)\b/g, '$1'),
  )
    .replace(/met(?:er|re)s?/g, 'm')
    .replace(/times|multiplied by|[×*]/g, 'x')
    .replace(/divided (?:it )?by|÷/g, '/')
    .replace(/equals|is equal to/g, '=')
    .replace(/−/g, '-')
    .replace(/\bnone\b/g, '0')
    .replace(/,\s*(?:because|since)/g, ' because')
    .replace(/[.!;]+(?=\s)/g, ';');
}
/** Every number the student wrote or said. Exponents and unit superscripts are not counted. */
export function numbersIn(raw: string) {
  return (
    normalise(raw)
      .replace(/m(?:²|\^?2)(?!\d)|²|\^\s*2(?!\d)/g, ' ')
      .match(/\d+(?:\.\d+)?/g) ?? []
  ).map(Number);
}
/** Whether an answer states the expected result anywhere. A model may never mark such an answer wrong. */
export function statesAnswer(g: Goal, f: Pick<Frame, 'variable'>, raw: string) {
  const nums = numbersIn(raw),
    s = Math.sqrt(g.value);
  if (g.kind === 'estimate') return nums.includes(Math.floor(s)) && nums.includes(Math.floor(s) + 1);
  if (g.kind === 'parabola') {
    const count = f.variable === 0 ? 1 : f.variable > 0 ? 2 : 0;
    return nums.includes(count) || (count === 0 && /\bno\b/i.test(raw));
  }
  if (g.kind === 'equation') return nums.includes(g.value + 2);
  if (g.kind === 'fraction') return statesSum(problemFor(g.value), raw);
  if (g.kind === 'square' || g.kind === 'garden') return nums.includes(s);
  return false;
}
export function checkMath(g: Goal, f: Pick<Frame, 'variable'>, raw: string) {
  const n = g.value,
    s = Math.sqrt(n);
  const t = normalise(raw)
    .replace(/\s+|[.!]$/g, '')
    .replace(/\.0+(?!\d)/g, '');
  if (!t || t.includes('?') || /don.?tknow|unsure|notsure|maybe|notcertain/.test(t)) return 'unclear';
  if (g.kind === 'open' || g.kind === 'earth') return 'model';
  if (g.kind === 'fraction') return checkFraction(problemFor(g.value), raw).status;
  const nums = numbersIn(raw);
  const only = (...allowed: number[]) => nums.every((x) => allowed.includes(x));
  if (g.kind === 'parabola') {
    const count = f.variable === 0 ? 1 : f.variable > 0 ? 2 : 0;
    const said =
      /^(?:thereare|thereis|ithas|itcrosses|isee|icansee)?(\d+|no)(?:distinct)?(?:real)?(?:roots?|points?|crossings?|intersections?|solutions?|zeros?)?$/.exec(
        t,
      )?.[1];
    if (said !== undefined) return (said === 'no' ? 0 : Number(said)) === count ? 'correct' : 'retry';
    // An explained count: "two because the curve crosses in two places", "it crosses twice", "no real roots because…".
    const counted =
      /^(?:there(?:are|is)|ithas|itcrosses|itis|it's|i(?:can)?see|ithink)*(\d+|no)(?:distinct|different)?(?:real)?(?:roots?|points?|places|times|crossings?|intersections?|solutions?|zeros?)?(?=because|since|as|[,;:])/.exec(
        t,
      )?.[1];
    const times = /n[o']?t(?:ever)?(?:cross|touch|reach|meet)|never/.test(t)
      ? 0
      : /twice/.test(t)
        ? 2
        : /(?:crosses|touches|meets)(?:itonly|only|just|it)*(?:once|at1)/.test(t)
          ? 1
          : undefined;
    const number = counted === undefined ? times : counted === 'no' ? 0 : Number(counted);
    return number === undefined ? 'unclear' : number === count ? 'correct' : 'retry';
  }
  if (g.kind === 'equation') {
    const total = 2 * n + 2,
      answer = n + 2;
    const e = t.replace(/^(?:xis|theansweris|it(?:is|.s)|its)/, (p) => (p === 'xis' ? 'x=' : ''));
    if (
      [
        String(answer),
        'x=' + answer,
        total + '-' + n + '=' + answer,
        'x=' + total + '-' + n + '=' + answer,
        answer + '+' + n + '=' + total,
      ].includes(e)
    )
      return 'correct';
    // A stated value followed by a reason: "5 because 5 + 3 = 8". An expression such as "8 - 3 = 5" is not a stated value.
    const stated = /^(?:x=)?(\d+(?:\.\d+)?)(?![\d.+\-x/=])(.*)$/.exec(e);
    if (!stated) {
      // The working first, then the value: "x + 3 = 8 so x = 5", "I subtracted 3 from both sides and got 5".
      const ends = [...e.matchAll(/(?:x=|xis|(?:so|and|i)(?:i|we)?(?:got|get)|answeris|soit(?:is|.s))(\d+(?:\.\d+)?)(?![\d.+\-x/=])/g)];
      return ends.length ? (Number(ends.at(-1)![1]) === answer ? 'correct' : 'retry') : 'unclear';
    }
    if (Number(stated[1]) !== answer) return 'retry';
    return !stated[2] || (/^(?:because|since|as|so|,|;|:)/.test(stated[2]) && only(answer, n, total))
      ? 'correct'
      : 'unclear';
  }
  if (g.kind === 'estimate') {
    const low = Math.floor(s);
    const e = t.replace(/^(?:it(?:is|.s)|its|theyare|√\d+(?:is)?|itlies)?(?:between)?/, '');
    let pair = /^(\d+)(?:and|,|-|to|<√\d+<)(\d+)(?![\d.])(.*)$/.exec(e);
    // The square numbers first, then the roots: "49 and 64 so 7 and 8".
    if (pair && Number(pair[1]) === low * low && Number(pair[2]) === (low + 1) ** 2)
      pair = /(?:so|means|then|is|between)(\d+)(?:and|to|-)(\d+)(?![\d.])()$/.exec(pair[3]);
    if (!pair) return 'unclear';
    const [a, b] = [Number(pair[1]), Number(pair[2])].sort((x, y) => x - y);
    if (a !== low || b !== low + 1) return 'retry';
    return !pair[3] ||
      (/^(?:because|since|as|so|,|;|:)/.test(pair[3]) && only(low, low + 1, low * low, (low + 1) ** 2, n))
      ? 'correct'
      : 'unclear';
  }
  // "Not half, it is 6" rejects the halving idea; it does not show it.
  const halved = t.replace(/(?:not|n.t|insteadof|ratherthan)(?:just|the|to|be|a|by)*hal(?:f|ve|ving|ved)(?:of)?(?:it|\d+)?/g, '');
  // A unit is a metre after a number or the word metre, never the "m" inside a word such as "makes".
  const unit = /\d\s*m(?![a-z])|\bmet(?:er|re)s?\b/i.test(raw);
  if (/^\d+m(?:²|\^?2)$/.test(t)) return 'unit';
  if (
    t.includes(n + '/2') ||
    t.includes(n + 'by2') ||
    halved.includes('halv') ||
    halved.includes('inhalf') ||
    halved.includes('half') ||
    t.includes('idividedby2') ||
    t.includes('i/2') ||
    t === '/2' ||
    t.includes('idivided' + n + 'by2') ||
    t.includes('idivided' + n + '/2')
  )
    return 'halved';
  const value = String(s),
    side = value + 'm?',
    area = n + '(?:m²|m2|m\\^2)?';
  const proof = new RegExp(
    '^(?:(?:it(?:is|.s))?' +
      side +
      '(?:because|since|as|,|so|:|;))?(?:' +
      side +
      '(?:x|by)' +
      side +
      '(?:(?:=|is|gives|makes)' +
      area +
      ')?|' +
      area +
      '=' +
      side +
      '(?:x|by)' +
      side +
      '|' +
      value +
      '(?:²|\\^2)=' +
      area +
      ')$',
  );
  const sameFactors = new RegExp(
    '^(?:' +
      side +
      '(?:because|as|since))?(?:' +
      side +
      '(?:rows?of|rows?and)' +
      side +
      '(?:tiles?|columns?)?|' +
      value +
      'multipliedbyitself(?:=|is|gives|makes)' +
      area +
      '|' +
      value +
      'squared(?:=|is|gives|makes)' +
      area +
      ')$',
  );
  if (proof.test(t) || sameFactors.test(t)) return g.kind === 'garden' && !unit ? 'unit' : 'correct';
  if (new RegExp('^(?:√' + n + '=|x=)?' + side + '$').test(t)) return 'reason';
  if (Number(t) === n / 2) return 'unclear';
  if (/^\d+(?:\.\d+)?m?$/.test(t)) return 'retry';
  // Explained answers outside the forms above. The side the student states decides the verdict.
  // A claim about the side or root wins; otherwise a leading number counts unless it is the area itself ("36 = 6 × 6").
  const claims = [
    ...t.matchAll(/(?:(?:side|edge|root|answer)[a-z\d]{0,24}?(?:is|are|=|measures)|√\d+=)(\d+(?:\.\d+)?)/g),
  ];
  const lead = /^[,;:]*(?:it(?:is|.s)|its|so|i(?:think|got|get|say)(?:it(?:is|.s)|its)?)?(\d+(?:\.\d+)?)/.exec(halved)?.[1];
  const said = claims.length
    ? Number(claims.at(-1)![1])
    : lead !== undefined && Number(lead) !== n
      ? Number(lead)
      : undefined;
  const half = n / 2;
  const halving =
    half !== s && new RegExp('(?<![\\d.])(?:2(?:x|by|rowsof)' + half + '|' + half + '(?:x|by)2)(?![\\d.])').test(t);
  if (halving && (said === undefined || said === 2 || said === half)) return 'halved';
  if (said !== undefined && said !== s) return said === half ? 'halved' : 'retry';
  const shown = new RegExp(
    '(?<![\\d.])' +
      value +
      'm?(?:(?:x|by)' +
      value +
      'm?(?![\\d.])|x?itself|squared|²|\\^2|rows?(?:of|and)' +
      value +
      '(?![\\d.]))',
  ).test(t);
  if (shown && only(s, n)) return g.kind === 'garden' && !unit ? 'unit' : 'correct';
  if (said === s && !shown) return 'reason';
  return 'unclear';
}

function earthActivity(stage: number, f: TurnFrame, event: Input): Reply {
  const i = Math.min(2, stage - 1);
  const questions = [
    'Which control carries the marker around Earth’s axis, Spin or Orbit?',
    'Which motion completes a year, rotation on the axis or orbit around the Sun?',
    'If Earth spun a little more slowly with the same orbit, would a day get longer or shorter?',
  ];
  const explanations = [
    'Stop Orbit. Follow the gold point as Earth turns. It moves between the bright and dark halves.',
    'Now leave Orbit on and turn Spin off. Follow the centre of the planet along the path.',
    'Imagine the gold point moving slightly more slowly. The path around the Sun stays unchanged.',
  ];
  const checks = [
    /\b(spin|spins|spinning|rotation|rotate|rotates|rotating|turn(?:s|ing)? (?:on|around) (?:its|the|an) (?:own )?axis)\b/i,
    /\b(orbit|orbits|orbiting|revolution|revolve|revolves|revolving|(?:go|goes|going|move|moves|moving|travel|travels|travelling|path|journey|trip) (?:a?round) (?:the )?sun)\b/i,
    /\b(longer|increase|long)\b/i,
  ];
  const opposite = [checks[1], checks[0], /\b(shorter|decrease|short)\b/i];
  const q = questions[i],
    text = event.text;
  if (isAside(event)) {
    const selection = f.focus ? 'You selected ' + f.focus + '. ' : '';
    return say(
      'demonstrate',
      [selection + explanations[i], 'The sizes and speeds are simplified. Compare the two motions separately.'],
      q,
      'Separate the motion of a point from the motion of the whole planet.',
      'unassessed',
      true,
    );
  }
  if (event.kind !== 'answer')
    return say('experiment', [explanations[i]], q, 'Change a single control and observe its effect.');
  // What the student rules out ("not orbit") and their reason ("because rotation makes a day") are not the prediction.
  const claim = text.replace(
    /(?:\bnot|n['’]t|\binstead of|\brather than)\s+(?!sure\b)(?:(?:the|be|get|an?|its|going to|just)\s+)*[a-z]+/gi,
    ' ',
  );
  const opening = claim.split(/\b(?:because|since|as)\b/i)[0];
  const settles = (t: string) => checks[i].test(t) !== opposite[i].test(t);
  const prediction = settles(opening) ? opening : claim;
  const right = checks[i].test(prediction),
    wrong = opposite[i].test(prediction);
  if (right === wrong || /\b(not|maybe|unsure)\b|\?/i.test(claim))
    return say(
      'clarify',
      ['Tell me which one you predict. You can try the controls before you decide.'],
      q,
      'I need a single prediction before I can check.',
      'unclear',
    );
  if (!right)
    return say(
      'demonstrate',
      [explanations[i], 'Try following just one point. What happens to it?'],
      q,
      'Try separating the motions before predicting again.',
      'retry',
      true,
    );
  return say(
    'advance',
    [
      [
        'Yes. Spin turns the marked place around the axis.',
        'Exactly. One journey around the Sun marks one year.',
        'Yes. A slower spin takes longer to bring a place back to daylight.',
      ][i],
    ],
    'Ready for the next goal?',
    'Your prediction fits the model.',
    'correct',
  );
}
function fractionActivity(g: Goal, f: TurnFrame, event: Input): Reply {
  const p = problemFor(g.value),
    [a, b, c, d] = p;
  const k = lcm(b, d),
    total = sumOf(p);
  const q = 'What is ' + fractionQuestion(p) + '? Give one fraction and say how you got it.';
  const as = (x: number, y: number, m: number) => x * (m / y) + '/' + m;
  if (isAside(event))
    return say(
      'explain',
      [
        'Cut both strips into pieces of the same size first. Pieces of 1/' +
          k +
          ' work for both: ' +
          a +
          '/' +
          b +
          ' is ' +
          as(a, b, k) +
          ' and ' +
          c +
          '/' +
          d +
          ' is ' +
          as(c, d, k) +
          '.',
      ],
      q,
      'This is a guided hint for the current problem.',
      'unassessed',
      true,
    );
  if (event.kind === 'experiment') {
    const m = f.variable;
    const fits = m > 1 && m % b === 0 && m % d === 0;
    return say(
      'experiment',
      [
        fits
          ? 'Now both strips are cut into pieces of 1/' +
            m +
            '. ' +
            a +
            '/' +
            b +
            ' is ' +
            as(a, b, m) +
            ' and ' +
            c +
            '/' +
            d +
            ' is ' +
            as(c, d, m) +
            '. How many pieces of 1/' +
            m +
            ' are there altogether?'
          : 'With ' + m + ' equal pieces, the cuts do not line up with both strips yet. Try another number.',
      ],
      q,
      'Matching the size of the pieces is what lets fractions be added.',
    );
  }
  if (event.kind !== 'answer') {
    const r = say(
      'demonstrate',
      [
        g.objective,
        'Here are ' +
          a +
          '/' +
          b +
          ' and ' +
          c +
          '/' +
          d +
          ' as strips of the same length. To add them, the pieces must be the same size. Use the slider to cut both strips.',
      ],
      q,
      'Adding fractions starts with pieces of the same size.',
    );
    r.cues[1].write = fractionQuestion(p) + ' = ?';
    return r;
  }
  const check = checkFraction(p, event.text);
  if (check.status === 'unclear')
    return say(
      'clarify',
      ['Write your answer as one fraction, like 3/4, and tell me how you got it.'],
      q,
      'I need one fraction before I can check.',
      'unclear',
    );
  if (check.status === 'correct') {
    const r = say(
      'advance',
      [
        b === d
          ? 'Yes. Both strips already have pieces of 1/' +
            b +
            ', so ' +
            a +
            ' + ' +
            c +
            ' = ' +
            (a + c) +
            ' pieces: ' +
            (a + c) +
            '/' +
            b +
            (show(total) === a + c + '/' + b ? '.' : ', which is ' + show(total) + '.')
          : 'Yes. In pieces of 1/' +
            k +
            ', ' +
            a +
            '/' +
            b +
            ' is ' +
            as(a, b, k) +
            ' and ' +
            c +
            '/' +
            d +
            ' is ' +
            as(c, d, k) +
            ', so together they make ' +
            show(total) +
            '.',
      ],
      'Ready for the next one?',
      f.helped
        ? 'You solved this with support. Try a fresh one on your own.'
        : 'Your answer checks out. You matched the pieces before adding.',
      'correct',
    );
    r.cues[0].write = fractionQuestion(p) + ' = ' + show(total);
    r.board = { variable: k };
    return r;
  }
  if (f.repairs >= 2)
    return say(
      'choice',
      ['Let’s slow down. You can review the strips with me, try again, or leave this for later.'],
      q,
      'Two attempts suggest a different approach would help.',
      'retry',
    );
  const said = check.answer ? show(check.answer) : 'That';
  const bigger = b * c > a * d ? c + '/' + d : a + '/' + b;
  const other = check.answer && check.answer[1] === b ? c + '/' + d : a + '/' + b;
  const lines: [string, string] =
    check.misconception === 'fractions.add-denominators'
      ? [
          'You added the bottom numbers too: ' +
            b +
            ' + ' +
            d +
            ' = ' +
            (b + d) +
            '. The bottom number only says how big each piece is.',
          said +
            ' is no bigger than ' +
            bigger +
            ', one of the parts. Adding a second part must give more. ' +
            (b === d
              ? 'Both strips already have pieces of 1/' + b + ': count them together.'
              : 'Cut both strips into pieces of 1/' + k + ' and count again.'),
        ]
      : check.misconception === 'fractions.add-numerators-only'
        ? [
            'You kept pieces of 1/' + (check.answer?.[1] ?? k) + ', but ' + other + ' is cut into different pieces.',
            'Cut both strips into pieces of 1/' + k + ' first, then add the top numbers.',
          ]
        : check.misconception === 'fractions.unscaled-numerators'
          ? [
              k +
                ' is a good common bottom number. The top numbers have to change too: ' +
                a +
                '/' +
                b +
                ' becomes ' +
                as(a, b, k) +
                '.',
              'Change ' + c + '/' + d + ' the same way, then add.',
            ]
          : check.misconception === 'fractions.multiply-instead'
            ? [
                'Multiplying gives ' +
                  a * c +
                  '/' +
                  b * d +
                  ', a part of a part. Adding puts the two amounts together.',
                'Cut both strips into pieces of 1/' + k + ' and count all the pieces.',
              ]
            : [
                'Check by cutting both strips into pieces of 1/' + k + '.',
                'Count how many of those pieces there are altogether.',
              ];
  const r = say('demonstrate', lines, q, 'A visual check with matching pieces shows the mismatch.', 'retry', true);
  r.cues[0].write = fractionQuestion(p) + ' ≠ ' + said;
  r.board = { variable: k };
  return r;
}
export type TurnFrame = Pick<
  Frame,
  'variable' | 'rows' | 'helped' | 'repairs' | 'reply' | 'focus' | 'success' | 'aside'
>;
export function activity(g: Goal, f: TurnFrame, event: Input): Reply {
  const { kind, value: n } = g;
  const side = Math.sqrt(n),
    rows = f.rows,
    cols = n / rows;
  if (kind === 'earth') return earthActivity(n, f, event);
  if (kind === 'fraction') return fractionActivity(g, f, event);
  const question =
    kind === 'square'
      ? 'A square contains ' + n + ' tiles. How many fit along each side? Show how you know.'
      : kind === 'garden'
        ? 'A square garden covers ' + n + ' m². How long is one side? Give the unit and a multiplication check.'
        : kind === 'estimate'
          ? 'Which two consecutive integers is √' + n + ' between? Enter both, joined by “and”.'
          : kind === 'equation'
            ? 'What is x if x + ' + n + ' = ' + (2 * n + 2) + '?'
            : kind === 'parabola'
              ? 'How many distinct real roots can you see at c = ' + f.variable + '?'
              : g.evidence;
  const focus = f.focus ? 'Look at ' + f.focus.slice(0, 60) + '. ' : '';
  const check = event.kind === 'answer' ? checkMath(g, f, event.text) : null;
  if (isAside(event)) {
    const q = event.text.toLowerCase();
    if (/\bunits?\b|metres?|meters?|m²/.test(q))
      return say(
        'explain',
        [
          'Use metres for a length and square metres for an area. Count individual tiles when there is no physical unit.',
        ],
        question,
        'You asked about units. Your problem is unchanged.',
      );
    if (/(two|2) rows?|why (not )?(two|2)|hal[fv]|÷\s*2/.test(q) && kind === 'square') {
      return say(
        'demonstrate',
        [
          focus +
            (n % 2
              ? 'Two equal rows would require splitting a tile.'
              : 'Two rows of ' + n / 2 + ' give the right total. Compare the two edges. Are they equal?'),
          'The number of rows and the number in a row have to match for a square.',
        ],
        question,
        'Comparing two sides helps distinguish a rectangle from a square.',
        'unassessed',
        true,
      );
    }
    const hint =
      kind === 'equation'
        ? 'Remove ' + n + ' from both sides. Check your answer by adding it back.'
        : kind === 'parabola'
          ? 'Trace the horizontal axis. A touch counts once.'
          : kind === 'estimate'
            ? 'Try squaring each nearby integer. Find one square smaller than ' + n + ' and one larger.'
            : kind === 'garden'
              ? 'A side measures length. Multiply it by itself to check the area.'
              : event.kind === 'example'
                ? 'For example, nine counters can form three rows of three. That makes three the square root of nine.'
                : event.kind === 'deeper'
                  ? 'Both a positive number and its negative square to the same area. A physical side uses the nonnegative root.'
                  : 'Count the tiles along the top and down the left. A square needs the same count both ways.';
    return say(
      'explain',
      [focus + hint],
      question,
      'This is a guided hint for the current problem.',
      'unassessed',
      true,
    );
  }
  if (event.kind === 'experiment') {
    return say(
      'experiment',
      [
        kind === 'square'
          ? 'You have ' +
            rows +
            ' rows of ' +
            cols +
            '. ' +
            (rows === cols
              ? 'The two edges match. How would you prove the area?'
              : 'You kept all ' + n + ' tiles. What needs to change for the edges to match?')
          : kind === 'equation'
            ? 'The same amount came off both sides. What remains beside x?'
            : 'Look where the curve meets the horizontal axis. What changed?',
      ],
      question,
      'You changed the arrangement. Check the result before moving on.',
    );
  }
  if (!check) {
    if (kind === 'square') {
      const r = say(
        'demonstrate',
        [
          'Here are ' + n + ' tiles. Trace the top edge with me.',
          'Now look down the left edge. What has to be true about those two lengths?',
        ],
        question,
        'Connecting area to a side length starts with equal edges.',
      );
      r.cues[0].focus = 'top';
      r.cues[1].focus = 'both';
      return r;
    }
    return say(
      'check',
      [
        kind === 'garden'
          ? 'Let’s try a new situation without the tiles. The area is ' + n + ' square metres.'
          : kind === 'estimate'
            ? 'Some numbers do not make perfect squares. We can still locate their roots.'
            : kind === 'equation'
              ? 'The two sides balance. Move the slider to subtract equally.'
              : 'Move the curve up and down. A root is a point where the height is zero.',
      ],
      question,
      'Apply the idea in a new setting.',
    );
  }
  const choice = nextAction(
    { phase: kind === 'square' ? 'teaching' : 'transfer', attempt: f.repairs },
    {
      hintUsed: f.helped,
      misconceptionIds: check === 'halved' ? ['halving'] : [],
      verdict:
        check === 'correct'
          ? 'correct'
          : ['unclear', 'reason', 'unit'].includes(check)
            ? 'insufficient-evidence'
            : 'incorrect',
    },
  );
  if (check === 'correct')
    return say(
      'advance',
      [
        kind === 'square' || kind === 'garden'
          ? 'Exactly. ' + side + ' times ' + side + ' is ' + n + ', so the sides match.'
          : kind === 'estimate'
            ? 'Yes. The squares on either side are ' + Math.floor(side) ** 2 + ' and ' + Math.ceil(side) ** 2 + '.'
            : kind === 'equation'
              ? 'Correct. Putting your value back makes both sides equal.'
              : 'Yes. Each distinct place where the graph meets the axis gives one real root.',
      ],
      'Ready to try the next idea?',
      f.helped
        ? 'You solved this with support. Try a fresh example independently.'
        : 'Your answer checks out. We can move on.',
      'correct',
    );
  if (choice === 'offer-choice' && check !== 'unclear')
    return say(
      'choice',
      ['Let’s slow down. You can review the picture with me, try again, or leave this for later.'],
      question,
      'Two attempts suggest a different approach would help.',
      'retry',
    );
  if (check === 'unit')
    return say(
      'clarify',
      ['Show the side in metres and the area in square metres.'],
      question,
      'Clarify the unit before we check.',
      'unclear',
    );
  if (check === 'unclear' || check === 'reason')
    return say(
      'clarify',
      [
        check === 'reason'
          ? 'How could you check that length using multiplication?'
          : 'Walk me through your method. What calculation did you use?',
      ],
      question,
      'I need more evidence before I can assess this.',
      'unclear',
    );
  if (check === 'halved') {
    const r = say(
      'demonstrate',
      [
        'Halving ' + n + ' does give ' + n / 2 + '. That finds half the area.',
        n % 2
          ? 'Two equal rows would split a tile. Find whole rows with matching sides.'
          : 'Here are two rows of ' + n / 2 + '. The total stayed the same. Which two sides must match?',
      ],
      question,
      'You halved the area. A square root asks for two equal factors.',
      'retry',
      true,
    );
    r.cues[0].write = n + ' ÷ 2 = ' + n / 2;
    r.cues[1].focus = 'both';
    return r;
  }
  return say(
    'experiment',
    [
      kind === 'equation'
        ? 'Check your result by putting it back in place of x.'
        : kind === 'parabola'
          ? 'Check for a single touch as well as crossings.'
          : 'Try another arrangement. Which factor pair gives equal edges?',
    ],
    question,
    'A visual check may reveal the mismatch.',
    'retry',
    true,
  );
}
