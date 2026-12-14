import type { Goal, Outline, Frame, Input, Reply } from '../../../protocol/src/live-classroom.ts';
import type { Lesson } from '../../../protocol/src/classroom.ts';
import { nextAction } from './policy.ts';

export function pairs(area: number) {
  return Array.from({ length: Math.floor(Math.sqrt(area)) }, (_, i) => i + 1).filter((i) => area % i === 0);
}
export function initialFrame(goal: Goal): Frame {
  return {
    draft: '',
    ask: '',
    focus: '',
    rows: goal.kind === 'square' ? Math.sqrt(goal.value) : 1,
    variable: goal.kind === 'parabola' ? Math.min(9, goal.value) : 0,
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
export function subjectFor(s: string) {
  // Whole words only, so "Geography", "balanced diet" or "Times Square" do not open a mathematics lesson.
  if (/\b(?:earth(?!quakes?\b)|day and night|days and years|orbit of earth)\b/i.test(s)) return 'earth';
  if (/\bparabolas?\b|\bquadratics?\b|\bx\s*[²^]/i.test(s)) return 'parabola';
  if (/\balgebra|(?<!chemical\s)\bequations?\b|\bx\s*\+/i.test(s)) return 'equation';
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
export function guidedOutline(topic: string, lessons: Lesson[]): Outline {
  const kind = subjectFor(topic);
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
  return { action, cues: lines.map((say) => ({ say })), question, why, verdict, assisted, marks: [] };
}
export function isAside(event: Input) {
  return ['ask', 'hint', 'example', 'simplify', 'deeper'].includes(event.kind);
}
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const longestFirst = (words: string[]) => [...words].sort((a, b) => b.length - a.length).join('|');
const TENS_WORDS = `(?:${TENS.join('|')})(?:[\\s-]+(?:${longestFirst(ONES.slice(1, 10))}))?`;
const SPOKEN = new RegExp(
  `\\b(?:(?:a|one)[\\s-]+hundred(?:(?:[\\s-]+and)?[\\s-]+(?:${TENS_WORDS}|${longestFirst(ONES)}))?|${TENS_WORDS}|${longestFirst(ONES)})\\b`,
  'gi',
);
/** Spoken numbers up to 199 become digits: "forty-nine" → 49, "a hundred and twenty one" → 121. */
export function spokenNumbers(text: string) {
  return text.replace(SPOKEN, (match) => {
    let total = 0;
    for (const w of match.toLowerCase().split(/[\s-]+/)) {
      if (w === 'hundred') total = (total || 1) * 100;
      else if (w !== 'a' && w !== 'and') total += ONES.includes(w) ? ONES.indexOf(w) : (TENS.indexOf(w) + 2) * 10;
    }
    return String(total);
  });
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
  const nums = numbersIn(raw);
  const only = (...allowed: number[]) => nums.every((x) => allowed.includes(x));
  if (g.kind === 'parabola') {
    const count = f.variable === 0 ? 1 : f.variable > 0 ? 2 : 0;
    const said =
      /^(?:thereare|thereis|ithas|itcrosses|isee|icansee)?(\d+|no)(?:distinct)?(?:real)?(?:roots?|points?|crossings?|intersections?|solutions?|zeros?)?$/.exec(
        t,
      )?.[1];
    if (said === undefined) return 'unclear';
    return (said === 'no' ? 0 : Number(said)) === count ? 'correct' : 'retry';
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
    if (!stated) return 'unclear';
    if (Number(stated[1]) !== answer) return 'retry';
    return !stated[2] || (/^(?:because|since|as|so|,|;|:)/.test(stated[2]) && only(answer, n, total))
      ? 'correct'
      : 'unclear';
  }
  if (g.kind === 'estimate') {
    const low = Math.floor(s);
    const e = t.replace(/^(?:it(?:is|.s)|its|theyare|√\d+(?:is)?|itlies)?(?:between)?/, '');
    const pair = /^(\d+)(?:and|,|-|to|<√\d+<)(\d+)(?![\d.])(.*)$/.exec(e);
    if (!pair) return 'unclear';
    const [a, b] = [Number(pair[1]), Number(pair[2])].sort((x, y) => x - y);
    if (a !== low || b !== low + 1) return 'retry';
    return !pair[3] ||
      (/^(?:because|since|as|so|,|;|:)/.test(pair[3]) && only(low, low + 1, low * low, (low + 1) ** 2, n))
      ? 'correct'
      : 'unclear';
  }
  // A unit is a metre after a number or the word metre, never the "m" inside a word such as "makes".
  const unit = /\d\s*m(?![a-z])|\bmet(?:er|re)s?\b/i.test(raw);
  if (/^\d+m(?:²|\^?2)$/.test(t)) return 'unit';
  if (
    t.includes(n + '/2') ||
    t.includes(n + 'by2') ||
    t.includes('halv') ||
    t.includes('inhalf') ||
    t.includes('half') ||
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
  const claims = [...t.matchAll(/(?:(?:side|edge|root|answer)[a-z\d]{0,24}?(?:is|are|=|measures)|√\d+=)(\d+(?:\.\d+)?)/g)];
  const lead = /^(?:it(?:is|.s)|its|so|i(?:think|got|get|say)(?:it(?:is|.s)|its)?)?(\d+(?:\.\d+)?)/.exec(t)?.[1];
  const said = claims.length
    ? Number(claims.at(-1)![1])
    : lead !== undefined && Number(lead) !== n
      ? Number(lead)
      : undefined;
  const half = n / 2;
  const halving =
    half !== s &&
    new RegExp('(?<![\\d.])(?:2(?:x|by|rowsof)' + half + '|' + half + '(?:x|by)2)(?![\\d.])').test(t);
  if (halving && (said === undefined || said === 2 || said === half)) return 'halved';
  if (said !== undefined && said !== s) return said === half ? 'halved' : 'retry';
  const shown = new RegExp(
    '(?<![\\d.])' + value + 'm?(?:(?:x|by)' + value + 'm?(?![\\d.])|x?itself|squared|²|\\^2|rows?(?:of|and)' + value + '(?![\\d.]))',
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
    /\b(spin|spinning|rotation|rotate|rotating)\b/i,
    /\b(orbit|orbiting|revolution|revolving)\b/i,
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
  const right = checks[i].test(text),
    wrong = opposite[i].test(text);
  if (right === wrong || /\b(not|maybe|unsure)\b|\?/i.test(text))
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
