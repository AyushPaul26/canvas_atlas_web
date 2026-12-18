import {
  planSchema,
  type Lesson,
  type Material,
  type Plan,
  type Step,
} from '../../../../packages/protocol/src/classroom.ts';
import { earthMotion, simpleEquations, spokenNumbers } from '../../../../packages/teacher/src/live/activities.ts';

type Example = [
  string,
  Step['visual'],
  number,
  string[],
  string,
  string,
  string,
  string,
  string,
  [string, string][],
  string[]?,
  string[]?,
];
function unit(title: string, subject: string, reason: string, examples: Example[]): Plan {
  return planSchema.parse({
    title,
    subject,
    reason,
    steps: examples.map(
      ([name, visual, n, cues, question, answer, hint, why, extra, help, options, labels], i) => ({
        id: 'part-' + i,
        title: name,
        visual,
        n,
        cues,
        question,
        answer,
        hint,
        why,
        extra,
        help,
        options,
        labels,
      }),
    ),
  });
}
function roots(side = 5) {
  const a = side * side;
  return unit(
    'Squares and square roots',
    'Mathematics',
    'Start with a square you can count. Then work backwards from its area to find the length of a side.',
    [
      [
        'Build a square',
        'tiles',
        side,
        [
          'Look at the gold row. Count the tiles across its top edge.',
          'Now stack ' + side + ' rows. A square has just as many tiles down as it has across.',
          'There are ' + side + ' groups of ' + side + '. Multiplying the two sides gives the area.',
        ],
        'How many tiles fill the square?',
        String(a),
        'Multiply ' + side + ' by itself.',
        side + ' × ' + side + ' = ' + a + ' square tiles.',
        'Imagine paving a courtyard with unit tiles. Each row needs ' +
          side +
          ' tiles and there are ' +
          side +
          ' rows.',
        [
          [
            'What is area?',
            'Area tells you how much surface is covered. Each little tile here covers one square unit.',
          ],
          [
            'Why multiply?',
            'Each of the ' +
              side +
              ' rows contributes ' +
              side +
              ' tiles. Multiplication counts those equal groups.',
          ],
        ],
      ],
      [
        'Read the square root',
        'tiles',
        side,
        [
          'We know the total now. This time, start with all ' + a + ' tiles.',
          'Follow the two edges. The same number must fit along each of them.',
          'The square root symbol asks for that nonnegative length. What number times itself gives ' + a + '?',
        ],
        'What is √' + a + '?',
        String(side),
        'Count the tiles along one edge only.',
        side + ' × ' + side + ' = ' + a + ', so √' + a + ' = ' + side + '.',
        'Squaring takes the side to the area. The square root reverses that trip from the area back to the side.',
        [
          [
            'Why not divide by two?',
            'Halving finds two equal groups. A square needs the group size to equal the number of groups.',
          ],
          [
            'Can it be negative?',
            'A negative number can square to a positive number. The √ symbol asks for the nonnegative square root, which also works for a length.',
          ],
        ],
      ],
      [
        'Try it with 36 tiles',
        'divide',
        6,
        [
          'Suppose you wrote 36 divided by 2 equals 18. That division is correct. What does 18 measure?',
          'Try a new arrangement. Keep all 36 tiles and compare the lengths of the two edges.',
          'Choose a layout with the same number across and down. Then give the length of one side.',
        ],
        'A square has 36 tiles. How many fit along one side?',
        '6',
        'Try the three arrangements. Point to two equal neighbouring edges.',
        '6 × 6 = 36. Two rows of 18 have the right area, but unequal sides.',
        'Try factor pairs of 36. In a square the two factors have to match.',
        [
          [
            'Is 18 incorrect?',
            '18 is the length of a row when there are two rows. That makes a rectangle. Compare 2 with 18.',
          ],
          [
            'Why are there still 36?',
            'Each tile moves to a new position. No tiles are added or removed. Count rows times columns to check.',
          ],
        ],
      ],
      [
        'Solve a new problem',
        'garden',
        7,
        [
          'A gardener wants a square patch with an area of 49 square metres.',
          'Picture the length of one fence. We need the length of one side, not the distance all around.',
          'Find a number that makes 49 when multiplied by itself. Include the unit in your answer.',
        ],
        'How long is one side of the garden?',
        '7 m',
        'Look for a pair of identical factors of 49.',
        'Each side is 7 m because 7 m × 7 m = 49 m².',
        'Imagine each square metre as a tile. How many tiles would you put in one row if the next edge must match?',
        [
          [
            'Which unit should I use?',
            'A length is measured in metres, m. The surface that it encloses is measured in square metres, m².',
          ],
          [
            'What does perimeter mean?',
            'Perimeter is the distance around the outside. For this task you only need one of the four sides.',
          ],
        ],
      ],
    ],
  );
}
const algebra = unit(
  'Balancing equations',
  'Algebra',
  'Think of an equation as a level scale. Watch what happens when the same weight leaves each side.',
  [
    [
      'Meet the unknown',
      'balance',
      3,
      [
        'The blue box has an unknown value, x. Each gold dot weighs one unit.',
        'The two sides balance. Together, the box and three units have the same weight as eight units.',
      ],
      'How many units sit beside x?',
      '3',
      'Count the gold dots on the left.',
      'x is the unknown. Three units are added to it.',
      'You have a bag and three loose marbles. Together they make eight marbles.',
      [['What is x?', 'A letter can stand in for a number we have not found yet.']],
    ],
    [
      'Keep both sides equal',
      'balance',
      3,
      [
        'Remove the same number of dots from both sides.',
        'Move the slider until only the box remains on the left.',
        'Read how many units balance it on the right.',
      ],
      'If x + 3 = 8, what is x?',
      '5',
      'Subtract 3 from each side.',
      'x = 8 − 3 = 5. Check by adding 3 back.',
      'Undo addition with subtraction. Whatever you do on the left, repeat it on the right.',
      [
        [
          'Why both sides?',
          'Subtracting only from one side changes its weight. Removing equal weights preserves equality.',
        ],
      ],
    ],
    [
      'Change the numbers',
      'balance',
      4,
      [
        'Here is a fresh scale. This time x plus four equals eleven.',
        'Remove matching pairs and check your result by adding four back.',
      ],
      'If x + 4 = 11, what is x?',
      '7',
      'Subtract 4 from 11.',
      '7 + 4 = 11, so the box contains 7 units.',
      'Start at eleven and count back four steps.',
      [['How do I check?', 'Replace x with your answer and add four. Does that give eleven?']],
    ],
  ],
);
const fractions = unit(
  'Fractions of a whole',
  'Mathematics',
  'Split the same strip in different ways to see how equivalent fractions work.',
  [
    [
      'Share a strip',
      'fraction',
      4,
      [
        'The whole strip is divided into four equal pieces.',
        'Tap a piece to change how many are filled. The denominator counts all the pieces.',
      ],
      'What is the denominator of 3/4?',
      '4',
      'Read the number below the fraction bar.',
      'The denominator is 4 because the whole has four equal parts.',
      'Imagine one chocolate bar divided evenly between four people.',
      [['What is the numerator?', 'It counts how many equal pieces are selected. It is written above the line.']],
    ],
    [
      'Make one half',
      'fraction',
      8,
      [
        'Keep the size of the strip the same. This time split it into eighths.',
        'Colour exactly half of it. Compare its length with the guide.',
      ],
      'How many eighths make one half?',
      '4',
      'Divide eight pieces into two equal groups.',
      '4/8 and 1/2 cover the same length.',
      'Two groups of four make eight. One of those groups is half.',
      [
        [
          'Why are they equal?',
          'Both the number of filled pieces and the number of total pieces have changed by the same factor.',
        ],
      ],
    ],
    [
      'A fresh fraction',
      'fraction',
      12,
      [
        'Build three quarters with twelve small pieces.',
        'Start by finding one quarter, then take three groups that size.',
      ],
      'How many twelfths equal three quarters?',
      '9',
      'Twelve divided by four gives three in each quarter.',
      '3 × 3 = 9, so 9/12 = 3/4.',
      'Share twelve slices equally among four friends. How many slices do three friends have?',
      [
        [
          'How do I simplify?',
          'Divide numerator and denominator by the same common factor. The filled length stays the same.',
        ],
      ],
    ],
  ],
);
const earth = unit(
  'Days and years',
  'Earth science',
  'Separate Earth’s spin from its path around the Sun. Change one motion at a time and observe the marked point.',
  [
    [
      'Follow a sunrise',
      'earth',
      1,
      [
        'Find the gold point on Earth. The illuminated side faces the Sun.',
        'Switch spin on and off. Watch the point move from light into darkness as Earth turns.',
        'Earth’s rotation gives most places their day and night.',
      ],
      'What carries the point from day into night?',
      'Spin',
      'Watch the Earth turn around its own axis.',
      'Earth rotates on its axis, carrying places through sunlight and shadow.',
      'Imagine turning a ball beside a lamp. A pencil mark moves between the bright and shaded halves.',
      [
        [
          'Why is one side dark?',
          'Light comes from one direction. The solid Earth blocks sunlight from reaching the far side.',
        ],
        ['Is this to scale?', 'Sizes, distances and speeds are simplified to make both motions visible together.'],
      ],
      ['Orbit', 'Spin'],
    ],
    [
      'Stop the orbit',
      'earth',
      2,
      [
        'Earth spins on its own axis and also travels around the Sun.',
        'Pause orbital motion in this model. Keep spin on and look at the same mark.',
        'These are separate controls in the simulation. Try switching between the diagram and 3D.',
      ],
      'With orbit off and spin on, will the point still move?',
      'Yes',
      'Look at the gold point relative to the illuminated edge.',
      'The mark moves as Earth spins even with the centre held still.',
      'Think of a spinning top. It can spin in one spot or move while spinning.',
      [['Can we really pause Earth?', 'No. This is a thought experiment that separates the two motions.']],
      ['Yes', 'No'],
    ],
    [
      'Measure a year',
      'earth',
      3,
      [
        'Follow the planet around the entire orbit.',
        'One orbit takes about 365.25 days. The simulation compresses time and distance.',
      ],
      'What does a complete orbit around the Sun measure?',
      'One year',
      'A rotation is close to one day.',
      'One trip around the Sun defines a year for Earth.',
      'A year is like one lap of a track. The runner can spin as they travel around it.',
      [
        [
          'Why leap years?',
          'A year is a little longer than 365 days. Calendars add a day in most years divisible by four to keep up.',
        ],
      ],
      ['One month', 'One day', 'One year'],
    ],
  ],
);
const graphs = unit('Slope of a line', 'Algebra', 'Connect the tilt of a line to the number that multiplies x.', [
  [
    'Read the rise',
    'plot',
    2,
    [
      'The line begins at the origin. Move one step to the right.',
      'For y = 2x, a one-unit increase in x gives a two-unit increase in y.',
    ],
    'In y = 2x, what is y when x is 3?',
    '6',
    'Multiply 3 by 2.',
    '2 × 3 = 6. The point (3, 6) lies on the line.',
    'A tap fills two litres each minute. After three minutes it has delivered six litres.',
    [['What is slope?', 'Slope measures change in y for a change of one in x.']],
  ],
  [
    'Reverse direction',
    'plot',
    1,
    [
      'Drag the slope below zero. Notice which way the line tilts.',
      'A negative slope falls as x increases. A zero slope is flat.',
    ],
    'Which slope makes a line fall to the right?',
    '−2',
    'Look for a value smaller than zero.',
    'A negative slope reduces y when x grows.',
    'A descending path gets lower as you travel forward.',
    [['What does zero do?', 'The height stays constant, so the graph is horizontal.']],
    ['2', '0', '−2'],
  ],
]);
const cycle = unit(
  'The water cycle',
  'Earth science',
  'Trace a drop from the ocean to a cloud and back to the ground.',
  [
    [
      'From water to vapour',
      'cycle',
      1,
      ['Sunlight warms surface water.', 'Some liquid water becomes invisible water vapour and enters the air.'],
      'What is this change called?',
      'Evaporation',
      'Liquid becomes gas.',
      'Evaporation transfers water from the surface to the air.',
      'A puddle slowly disappears on a warm day.',
      [['Does it have to boil?', 'No. Molecules can leave a liquid surface well below boiling temperature.']],
      ['Condensation', 'Evaporation', 'Rainfall'],
    ],
    [
      'Build a cloud',
      'cycle',
      2,
      [
        'As moist air rises it can cool.',
        'Water vapour can condense into tiny liquid droplets. Together they form visible clouds.',
      ],
      'What forms the tiny droplets?',
      'Condensation',
      'Gas becomes liquid.',
      'Condensation forms droplets when moist air cools sufficiently.',
      'Water droplets outside a cold glass come from the surrounding air.',
      [
        [
          'Is vapour visible?',
          'Water vapour is invisible. The white cloud is made of tiny droplets or ice crystals.',
        ],
      ],
      ['Evaporation', 'Runoff', 'Condensation'],
    ],
    [
      'Return to Earth',
      'cycle',
      3,
      [
        'Droplets combine and can fall as precipitation.',
        'Water runs into rivers or soaks into soil. Follow a drop back to the ocean.',
      ],
      'Which is precipitation?',
      'Rain',
      'Find the water falling from the cloud.',
      'Rain is liquid precipitation. Snow is another form.',
      'Follow a raindrop from your roof to a stream.',
      [['Where does runoff go?', 'Runoff travels downhill into streams, lakes and the sea.']],
      ['Rain', 'Vapour', 'A puddle'],
    ],
  ],
);
export const catalogue = [
  {
    id: 'roots',
    title: 'Squares and square roots',
    prompt: 'Why does √25 equal 5?',
    match:
      /√|\bsquare[\s-]*roots?\b|\broots?\s+of\s+\d|\b(?:perfect\s+)?squares?\s+(?:numbers?|and\s+(?:square\s+)?roots?)\b|\bperfect\s+squares?\b|\bpaving\b|^\s*squares?\s*$/i,
    plan: roots(),
  },
  {
    id: 'algebra',
    title: 'Balancing equations',
    prompt: 'How do I solve x + 3 = 8?',
    match: /\balgebra|(?<!chemical\s)\bequations?\b|\bsolve\s+for\s+[a-z]\b|\bbalanc\w*\s+(?:an?\s+|the\s+)?equations?|\bx\s*[+=]/i,
    plan: algebra,
  },
  {
    id: 'earth',
    title: 'Days and years',
    prompt: 'Why do we have day and night?',
    match:
      /\b(?:earth(?!quakes?)|orbits?|orbiting|planets?|sunsets?|sunrises?|astronomy|solar\s+system|day\s+and\s+night|days?\s+and\s+years?|seasons)\b/i,
    plan: earth,
  },
  {
    id: 'fraction',
    title: 'Fractions of a whole',
    prompt: 'How do equivalent fractions work?',
    match: /\bfractions?\b|\bnumerators?\b|\bdenominators?\b|\bhalves\b|\b(?:one|a|two|three)\s+(?:half|quarters?|thirds?|eighths?)\b|\b\d+\s*\/\s*\d+\b/i,
    plan: fractions,
  },
  {
    id: 'graph',
    title: 'Slope of a line',
    prompt: 'How does slope change a line?',
    match: /\bgraphs?\b|\bgraphing\b|\bslopes?\b|\bgradients?\b|\bstraight\s+lines?\b|\bplot(?:ting)?\s+(?:a\s+|the\s+)?(?:lines?|graphs?|points?)\b|\by\s*=\s*\d*\s*x\b/i,
    plan: graphs,
  },
  {
    id: 'water',
    title: 'The water cycle',
    prompt: 'How do clouds turn into rain?',
    match:
      /\bwater\s+cycle\b|\brain(?:fall|s|ing|drops?)?\b(?!\s*forests?)|\bclouds?\b(?!\s+(?:computing|storage|services?|servers?|platforms?))|\bevaporat|\bcondens|\bprecipitation\b|\bpuddles?\b/i,
    plan: cycle,
  },
];

export function getSample(prompt: string) {
  const item = catalogue.find(
    (c) =>
      c.match.test(prompt) &&
      (c.id !== 'algebra' || simpleEquations(prompt)) &&
      (c.id !== 'earth' || /\bseasons\b/i.test(prompt) || earthMotion(prompt)),
  );
  if (!item) return;
  const specified = prompt.match(/(?:√\s*|root\s+(?:of\s+)?)(\d{1,6})(?![\d.])/i);
  const length = Math.sqrt(Number(specified?.[1]));
  if (item.id === 'roots' && specified && (!Number.isInteger(length) || length < 1 || length > 12)) return;
  const plan = item.id === 'roots' && specified ? roots(length) : item.plan;
  return { topic: item.id, plan: structuredClone(plan) };
}
export function readingPlan(material: Material): Plan | undefined {
  const list = material.pages.flatMap((p, i) =>
    p
      .split(/(?<=[.?!])\s+|\n+/)
      .filter((s) => s.trim().length > 22)
      .map((s) => ({ p: i + 1, text: s.trim().slice(0, 350) })),
  );
  const examples: Example[] = [];
  for (const { p, text } of list) {
    const term = text.match(/\b[a-zA-Z]{5,}\b/g)?.sort((a, b) => b.length - a.length)[0];
    if (!term || term.length > 90 || examples.some((s) => s[5] === term)) continue;
    const gap = text.replaceAll(term, '_____');
    const from = Math.max(0, gap.indexOf('_____') - 85);
    const cloze = (from ? '…' : '') + gap.slice(from, from + 170) + (gap.length > from + 170 ? '…' : '');
    examples.push([
      'Page ' + p + ' · Recall ' + (examples.length + 1),
      'concept',
      p,
      [text, 'Read the line again. Which word completes this sentence?'],
      cloze.slice(0, 178),
      term,
      'Look for a word beginning with ' + term[0] + '.',
      text,
      'Write the idea in your own words before looking back.',
      [['Show the source line', text]],
      [],
      [cloze.slice(0, 175)],
    ]);
    if (examples.length === 4) break;
  }
  if (examples.length < 1) return;
  return unit(
    material.name,
    'Reading practice',
    'These fill-in-the-blank questions come directly from the selected text. Each step points to the source page.',
    examples,
  );
}
export function initialModel(step: Step) {
  return {
    spin: 0.05,
    orbit: 0.05,
    rotate: true,
    revolve: step.n !== 2,
    three: false,
    layout: 0,
    slope: step.n === 1 ? -2 : 2,
    parts: step.n === 4 ? 3 : 1,
    offset: 0,
  };
}
export function newLesson(
  plan: Plan,
  topic: string,
  prompt: string,
  source?: Material,
  mode: Lesson['mode'] = 'sample',
): Lesson {
  return {
    id: crypto.randomUUID(),
    prompt,
    source,
    mode,
    topic,
    plan,
    created: Date.now(),
    touched: Date.now(),
    index: 0,
    elapsed: 0,
    done: false,
    ink: {},
    attempts: {},
    chat: {},
    model: initialModel(plan.steps[0]),
  };
}
const COUNTED =
  'tiles?|pieces?|parts?|squares?|rows?|columns?|halves|quarters?|eighths?|twelfths?|slices?|units?|groups?';
export function correct(step: Step, input: string) {
  const normal = (s: string) =>
    spokenNumbers(s.trim().toLowerCase())
      .replaceAll('−', '-')
      .replace(/\s+/g, ' ')
      .replace(/\s*[.!]+$/, '');
  const n = normal(input),
    a = normal(step.answer);
  if (step.visual === 'garden')
    return /^(?:\d+)(?:\.0+)?\s*(m|metres?|meters?)?$/.test(n) && parseFloat(n) === step.n;
  if (/^-?\d+$/.test(a)) {
    // "5", "x = 5", "x = 5.", "25 tiles", "five" and "4/8" (when the pieces are eighths) all state the same number.
    const said = new RegExp('^(?:[a-z]\\s*=\\s*)?(-?\\d+)(?:\\.0+)?(?:\\s*/\\s*(\\d+)|\\s+(?:' + COUNTED + '))?$').exec(
      n,
    );
    // A fraction counts only where the step asks how many pieces of a given size, and only in those pieces.
    const pieces = step.visual === 'fraction' && /how many/i.test(step.question);
    return !!said && (!said[2] || (pieces && Number(said[2]) === step.n)) && Number(said[1]) === Number(a);
  }
  return a === n;
}
export function explain(s: Step, q: string, focus: string, model: Lesson['model']): string {
  const query = q.trim().toLowerCase();
  const calc = query.match(
    /^(?:what is |check |can you explain this working\? )?(\d{1,4})\s*([÷/+×x*−-])\s*(\d{1,4})(?:\s*=\s*(-?\d{1,9}(?:\.\d+)?))?\??$/,
  );
  if (calc) {
    const [, left, op, right, theirAnswer] = calc,
      a = Number(left),
      b = Number(right);
    if ((op === '÷' || op === '/') && !b) return 'Division by zero is undefined. Try a nonzero divisor.';
    const value = op === '+' ? a + b : ['-', '−'].includes(op) ? a - b : ['/', '÷'].includes(op) ? a / b : a * b;
    const display = Number.isInteger(value) ? ' = ' + value : ' ≈ ' + Number(value.toFixed(4));
    const equation = a + ' ' + op + ' ' + b + display + '. ';
    if (theirAnswer && Number(theirAnswer) !== value)
      return equation + 'Compare your result with this calculation, then try the step again.';
    if (s.visual === 'divide' && a === 36 && value === 18) return equation + s.help[0][1];
    return equation + 'How does that result relate to the question on the board?';
  }
  if (/(simpl|example|another|easier|don't understand|confused)/.test(query)) return s.extra;
  if (/hint|help|next/.test(query)) return s.hint;
  const pair = s.help.find(([key]) => key.toLowerCase() === query);
  if (pair) return pair[1];
  if (s.visual === 'divide' && /18|hal(f|v)|divid|÷|two/.test(query)) return s.help[0][1];
  if (s.visual === 'plot' && /slope|point|line/.test(query))
    return 'The current slope is ' + model.slope + '. For each step right, y changes by ' + model.slope + '.';
  if (s.visual === 'fraction' && /how many|fill|selected/.test(query))
    return (
      model.parts + ' of ' + s.n + ' pieces are filled. That is ' + model.parts + '/' + s.n + ' of this strip.'
    );
  if (/what is this|explain this|why this|selected|highlight/.test(query) && focus) return focus + ' — ' + s.extra;
  const score = s.help
    .map(([question, answer]) => ({
      answer,
      count: question
        .toLowerCase()
        .split(/\W+/)
        .filter(
          (w) =>
            w.length > 3 && !['what', 'does', 'have', 'that', 'this', 'there'].includes(w) && query.includes(w),
        ).length,
    }))
    .sort((a, b) => b.count - a.count)[0];
  if (score?.count) return score.answer;
  if (/why|how|edge|row|side|across/.test(query)) return s.extra;
  return (
    'This sample can help with the current step. Try “' +
    s.help[0][0] +
    '” or ask for a hint. A new question outside this lesson needs the connected tutor.'
  );
}
export function assisted(lesson: Lesson, id: string) {
  return (lesson.attempts[id] ?? []).some((a) => a.hinted);
}
export function duration(step: Step) {
  return step.cues.reduce((t, s) => t + Math.max(4.5, s.split(' ').length * 0.43 + 1.1), 0);
}
export function cueStart(step: Step, idx: number) {
  return duration({ ...step, cues: step.cues.slice(0, idx) });
}
export function cueAt(step: Step, t: number) {
  const idx = step.cues.findIndex((_, i) => cueStart(step, i + 1) > t);
  return idx < 0 ? step.cues.length - 1 : idx;
}
