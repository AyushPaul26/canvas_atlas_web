// The quiz game of a lesson. The AI writes it from the lesson record; when no AI is available it is built here from the
// same record: the maths of the lesson's own steps with the answers students really get wrong, its checks, its ideas,
// and the learner's remembered mistakes. A warm-up is the same game made only from remembered mistakes.
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import type { Game, Round, WorldName } from '../../../../../packages/protocol/src/game';
import type { Goal } from '../../../../../packages/protocol/src/live-classroom';
import type { Check, Mistake } from '../../../../../packages/protocol/src/mistakes';
import type { Study } from '../../../../../packages/protocol/src/study';
import { problemFor, question as sum, show, simplify, sumOf } from '../../../../../packages/teacher/src/live/fractions';
import { forTutor, relevant, RULE_MISTAKES } from '../../../../../packages/teacher/src/live/mistakes';
import { lessonStudy, reached, studyKey, studyRecord } from './pack';

type Choose = Extract<Round, { kind: 'choose' }>;
type Told = { mission: string; win: string; right: string; wrong: string; down: string; revive: string };
/** What each world says when the lesson itself has no words for it. */
export const WORLD_WORDS: Record<WorldName, Told> = {
  plant: { mission: 'Keep the plant alive until it flowers.', win: 'Your plant is in full flower!', right: 'The plant drinks it in and grows a new leaf.', wrong: 'The plant cannot use that. Its leaves droop and it wilts.', down: 'The plant has wilted', revive: 'Bring the plant back' },
  heart: { mission: 'Keep the heart beating strong.', win: 'A strong, steady heartbeat!', right: 'The heart beats stronger.', wrong: 'The beat slips and the line goes flat.', down: 'The heart has stopped', revive: 'Restart the heart' },
  rocket: { mission: 'Fly the rocket all the way to the Moon.', win: 'Touchdown on the Moon!', right: 'The engines roar and the rocket climbs.', wrong: 'The engine coughs out and the rocket tips.', down: 'The engine has failed', revive: 'Relight the engine' },
  circuit: { mission: 'Get the bulb to shine at full power.', win: 'The whole room is glowing!', right: 'Current flows and the bulb shines brighter.', wrong: 'A spark, a pop, and the bulb goes dark.', down: 'The bulb went dark', revive: 'Fix the circuit' },
  flask: { mission: 'Brew the reaction without letting it go wrong.', win: 'A perfect reaction!', right: 'The mixture fizzes and rises in the flask.', wrong: 'The mixture turns black and smokes.', down: 'The reaction failed', revive: 'Start the reaction again' },
  bridge: { mission: 'Build the bridge and get the traveller across.', win: 'You crossed the bridge!', right: 'A new plank clicks into place.', wrong: 'The plank does not fit. It snaps and falls.', down: 'The bridge has broken', revive: 'Repair the bridge' },
  castle: { mission: 'Build the castle until its flags fly.', win: 'The flags fly over your castle!', right: 'The walls rise a little higher.', wrong: 'The stones crack and a tower crumbles.', down: 'A tower has fallen', revive: 'Rebuild the tower' },
  ship: { mission: 'Sail the ship safely to the island.', win: 'Land ahoy, you made it!', right: 'The wind fills the sails.', wrong: 'A storm breaks and the ship takes on water.', down: 'The ship is in trouble', revive: 'Save the ship' },
  planet: { mission: 'Keep the planet green and alive.', win: 'The planet is thriving!', right: 'The planet turns greener.', wrong: 'The planet overheats and its forests fade.', down: 'The planet is suffering', revive: 'Heal the planet' },
  quest: { mission: 'Cross the stones and reach the prize.', win: 'You reached the prize!', right: 'One leap closer to the prize.', wrong: 'The stone sinks and you fall in.', down: 'You fell in', revive: 'Climb back up' },
};
const FITS: [WorldName, RegExp][] = [
  ['plant', /photosynth|plant|leaf|leaves|seed|flower|soil|crop|farm|pollinat|germinat|chloroph/i],
  ['heart', /heart|blood|circulat|lung|breath|body|digest|muscle|organ|health|nerv|brain|cell|dna|disease|kidney/i],
  ['circuit', /circuit|electric|current|voltage|resist|bulb|magnet|light|lens|mirror|computer|program|algorithm/i],
  ['planet', /earth|planet|climate|environment|ecosystem|solar|moon|space|pollution|season|days and years|food chain/i],
  ['rocket', /force|motion|newton|gravity|veloc|accelerat|energy|momentum|friction|rocket|engine|work|pressure/i],
  ['flask', /chemi|acid|atom|molecul|react|metal|solution|gas|solid|liquid|state|heat|temperature|periodic|bond/i],
  ['castle', /histor|empire|king|queen|war|revolution|mughal|dynasty|independen|democra|constitution|government|parliament|civic|rights|coloni/i],
  ['ship', /geograph|ocean|sea|river|trade|map|monsoon|weather|climate|continent|route|water cycle|wind/i],
  ['bridge', /math|fraction|number|algebra|equation|geometr|square|root|triang|angle|graph|quadrat|percent|probab|ratio|area|statistic/i],
];
/** The world that suits a topic: its own words decide first, then its subject. */
export function worldFor(topic: string, subject = '', area?: string): WorldName {
  for (const text of [topic, subject]) {
    const found = FITS.find(([, words]) => words.test(text));
    if (found) return found[0];
  }
  return area === 'maths' ? 'bridge' : area === 'social' ? 'castle' : 'quest';
}

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
};
function hash(text: string) {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
/** The right answer moves to a place set by the question's wording, so it is not always the first. */
export function mixGame(game: Game): Game {
  return {
    ...game,
    rounds: game.rounds.map((r) => {
      if (r.kind !== 'choose') return r;
      const to = hash(r.question) % r.options.length;
      const options = r.options.filter((_, k) => k !== r.answer);
      options.splice(to, 0, r.options[r.answer]);
      return { ...r, options, answer: to };
    }),
  };
}
/** The steps to put in order, mixed, and never already right. */
export function mixItems<T extends { text: string }>(items: T[], salt = ''): T[] {
  const mixed = [...items].sort((a, b) => hash(a.text + salt) - hash(b.text + salt));
  return mixed.every((m, i) => m === items[i]) ? [...mixed.slice(1), mixed[0]] : mixed;
}
/** A choice round as a question worth asking again. */
export const checkOf = (r: Round): Check | undefined =>
  r.kind === 'choose' ? { question: r.question, options: r.options.map((o) => o.text), answer: r.answer, why: r.why } : undefined;

/** One card of the bonus round: true, or a wrong idea students really have. */
export type Statement = { text: string; fact: boolean };
/**
 * Prefer standalone cards. Older and offline games reuse explanations and common misconceptions.
 */
export function flashOf(game: Game): Statement[] | undefined {
  const seen = new Set<string>();
  const fresh = (text: string | undefined) => {
    const key = text?.trim().toLowerCase();
    return !!key && key.length <= 140 && !seen.has(key) && !!seen.add(key);
  };
  const facts: Statement[] = [],
    myths: Statement[] = [];
  function deck() {
    const most = Math.min(4, Math.min(facts.length, myths.length) + 1);
    const cards = [...facts.slice(0, most), ...myths.slice(0, most)];
    return cards.length >= 4 ? cards.sort((a, b) => hash(a.text) - hash(b.text)) : undefined;
  }
  for (const card of game.flash ?? []) {
    if (fresh(card.text)) (card.fact ? facts : myths).push(card);
  }
  const standalone = deck();
  if (standalone) return standalone;
  seen.clear();
  facts.length = myths.length = 0;
  for (const r of game.rounds) {
    if (r.kind !== 'choose') continue;
    if (fresh(r.why)) facts.push({ text: r.why, fact: true });
    r.options.forEach((o, i) => {
      if (i !== r.answer && fresh(o.belief)) myths.push({ text: o.belief!, fact: false });
    });
  }
  return deck();
}

type Say = Told;
type Option = { text: string; belief?: string; icon?: string };
function choose(say: Say, concept: string, question: string, right: Option, wrong: Option[], why: string, target?: string): Choose | undefined {
  const seen = new Set([right.text]);
  const others = wrong.filter((o) => o.text && !seen.has(o.text) && seen.add(o.text)).slice(0, 3);
  if (!others.length) return undefined;
  return {
    kind: 'choose',
    concept: clip(concept, 120),
    question: clip(question, 240),
    options: [
      { text: clip(right.text, 200), happens: say.right, ...(right.icon ? { icon: right.icon } : {}) },
      ...others.map((o) => ({
        text: clip(o.text, 200),
        happens: say.wrong,
        ...(o.icon ? { icon: o.icon } : {}),
        ...(o.belief ? { belief: clip(o.belief, 240) } : {}),
      })),
    ],
    answer: 0,
    why: clip(why, 240),
    ...(target ? { target } : {}),
  };
}

/** A question aimed at one remembered mistake: the one it was made on, or the belief beside what is true. */
function mistakeRound(m: Mistake, say: Say): Round | undefined {
  // The same question again after one right answer could be answered from memory: the idea itself is asked then.
  const c = m.streak ? undefined : m.check;
  if (c)
    return choose(
      say,
      m.concept,
      c.question,
      { text: c.options[c.answer] },
      c.options.flatMap((text, i) => (i === c.answer ? [] : { text, belief: m.belief })),
      c.why,
      m.id,
    );
  return choose(say, m.concept, 'Which one is true about ' + m.concept.toLowerCase() + '?', { text: m.fix }, [{ text: m.belief, belief: m.belief }], m.fix, m.id);
}

const rule = (id: keyof typeof RULE_MISTAKES) => RULE_MISTAKES[id].belief;
/** Questions on a maths or Earth step, with the wrong answers its known mistakes really give. */
function goalRounds(g: Goal, say: Say): (Round | undefined)[] {
  const n = g.value;
  if (g.kind === 'fraction')
    return [n, n + 3].map((v) => {
      const p = problemFor(v),
        [a, b, c, d] = p,
        right = show(sumOf(p));
      const wrong: Option[] = [
        { text: a + c + '/' + (b + d), belief: rule('fractions.add-denominators') },
        ...(b === d ? [] : [{ text: a + c + '/' + Math.max(b, d), belief: rule('fractions.add-numerators-only') }]),
        { text: show(simplify([a * c, b * d])), belief: rule('fractions.multiply-instead') },
      ];
      const common = (b * d) / (b === d ? b : Math.max(1, gcd(b, d)));
      return choose(say, 'Adding fractions', 'What is ' + sum(p) + '?', { text: right }, wrong,
        b === d
          ? 'The pieces are already the same size, so only the tops add: ' + (a + c) + '/' + b + (right === a + c + '/' + b ? '.' : ' = ' + right + '.')
          : 'Cut both into ' + common + ' equal pieces: ' + (a * common) / b + '/' + common + ' + ' + (c * common) / d + '/' + common + ' = ' + right + '.');
    });
  if (g.kind === 'square' || g.kind === 'garden') {
    const side = Math.round(Math.sqrt(n)),
      unit = g.kind === 'garden' ? ' m' : '';
    return [
      choose(say, 'Side of a square', 'A square has an area of ' + n + (unit ? ' square metres' : ' tiles') + '. How long is one side?',
        { text: side + unit },
        [{ text: n / 2 + unit, belief: rule('square-roots.halving') }, { text: n / 4 + unit, belief: 'The side of a square is a quarter of its area.' }, { text: side + 1 + unit }],
        side + ' × ' + side + ' = ' + n + ', so each side is ' + side + unit + '.'),
      choose(say, 'Square roots', 'Which sum shows that √' + n + ' is ' + side + '?', { text: side + ' × ' + side + ' = ' + n },
        [{ text: side + ' × 2 = ' + side * 2, belief: 'A square root is about doubling.' }, { text: n + ' ÷ 2 = ' + n / 2, belief: rule('square-roots.halving') }],
        'A square root is the number that, multiplied by itself, gives the area.'),
    ];
  }
  if (g.kind === 'estimate') {
    const low = Math.floor(Math.sqrt(n));
    return [choose(say, 'Estimating square roots', 'Between which two whole numbers is √' + n + '?', { text: low + ' and ' + (low + 1) },
      [{ text: low + 1 + ' and ' + (low + 2) }, { text: Math.floor(n / 2) + ' and ' + (Math.floor(n / 2) + 1), belief: rule('square-roots.halving') }],
      low + ' × ' + low + ' = ' + low * low + ' is too small and ' + (low + 1) + ' × ' + (low + 1) + ' = ' + (low + 1) ** 2 + ' is too big.')];
  }
  if (g.kind === 'equation')
    return [choose(say, 'Balancing an equation', 'x + ' + n + ' = ' + (2 * n + 2) + '. What is x?', { text: String(n + 2) },
      [{ text: String(3 * n + 2), belief: 'To undo adding a number, add it to the other side.' }, { text: String(2 * n + 2), belief: 'x is whatever stands after the equals sign.' }],
      'Take ' + n + ' from both sides: x = ' + (2 * n + 2) + ' − ' + n + ' = ' + (n + 2) + '.')];
  if (g.kind === 'parabola')
    return [choose(say, 'Moving a parabola', 'Where is the lowest point of y = x² − ' + n + '?', { text: '(0, −' + n + ')' },
      [{ text: '(0, ' + n + ')', belief: 'Subtracting a number from x² moves the curve up.' }, { text: '(' + n + ', 0)', belief: 'Subtracting a number from x² moves the curve sideways.' }],
      'Every height is ' + n + ' lower than on y = x², so the lowest point moves down to −' + n + '.')];
  if (g.kind === 'earth')
    return [
      choose(say, 'Why there is day and night', 'What gives a place on Earth day and then night?', { text: 'Earth spins around its own axis', icon: '🌍' },
        [{ text: 'The Sun travels around Earth', icon: '☀️', belief: 'The Sun goes around Earth every day.' }, { text: 'Earth travels around the Sun', icon: '🔄', belief: 'Earth’s path around the Sun makes day and night.' }],
        'Earth turns once in about 24 hours, carrying every place through light and shadow.'),
      choose(say, 'What a year is', 'What is one year?', { text: 'One trip of Earth around the Sun', icon: '🔄' },
        [{ text: 'One turn of Earth on its axis', icon: '🌍', belief: 'Earth spins once a year.' }, { text: 'One trip of the Moon around Earth', icon: '🌙', belief: 'The Moon’s path around Earth takes a year.' }],
        'Earth needs about 365 days to travel once around the Sun. One turn on its axis is only a day.'),
    ];
  return [];
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** A game built from the lesson record alone. Undefined when the lesson has nothing yet to ask about. */
export function lessonGame(l: Lesson, mistakes: Mistake[]): Game | undefined {
  const world = worldFor(l.plan.title + ' ' + l.prompt, l.plan.subject, l.area),
    say = WORLD_WORDS[world],
    steps = reached(l);
  const about = l.plan.title + ' ' + l.prompt + ' ' + steps.map((s) => s.goal?.title ?? s.title).join(' ');
  const pack: Study = l.study?.pack ?? lessonStudy(l);
  const rounds: (Round | undefined)[] = relevant(mistakes, about, 2).map((m) => mistakeRound(m, say));
  for (const s of steps) {
    if (s.goal && s.goal.kind !== 'open') rounds.push(...goalRounds(s.goal, say));
    else if (!l.tutor && s.options.length >= 2)
      rounds.push(choose(say, s.title, s.question, { text: s.answer }, s.options.filter((o) => o !== s.answer).map((text) => ({ text })), s.why));
  }
  for (const q of pack.quiz)
    if (q.options.length >= 2)
      rounds.push(choose(say, pack.title, q.question, { text: q.options[q.answer] }, q.options.flatMap((text, i) => (i === q.answer ? [] : { text })), q.why));
  if (pack.ideas.length > 1)
    pack.ideas.forEach((d, i) => {
      const others = pack.ideas.filter((_, k) => k !== i);
      rounds.push(choose(say, d.title, 'Which of these is about “' + clip(d.title, 80) + '”?', { text: d.points[0] },
        [others[i % others.length], others[(i + 1) % others.length]].map((o) => ({ text: o.points[0] })), d.points[1] ?? d.points[0]));
    });
  const asked = new Set<string>();
  const kept = rounds.filter((r): r is Round => !!r && !asked.has(r.question) && !!asked.add(r.question)).slice(0, 6);
  if (!kept.length) return undefined;
  return mixGame({ title: clip(l.plan.title, 120), world, mission: say.mission, win: say.win, rounds: kept });
}

/** A short game from remembered mistakes only, played before a lesson or from the mistake map. */
export function warmUp(mistakes: Mistake[], title = 'Warm-up'): Game | undefined {
  const list = mistakes.slice(0, 4);
  if (!list.length) return undefined;
  const world = worldFor(list.map((m) => m.topic).join(' '), list.map((m) => m.concept).join(' ')),
    say = WORLD_WORDS[world];
  const rounds = list.map((m) => mistakeRound(m, say)).filter((r): r is Round => !!r);
  return rounds.length ? mixGame({ title: clip(title, 120), world, mission: say.mission, win: say.win, rounds }) : undefined;
}

/** What the AI reads to write the game: the learner's mistakes first, then the lesson. */
export function gameContext(l: Lesson, mistakes: Mistake[], avoid: string[] = [], language?: string) {
  const about = l.plan.title + ' ' + l.prompt + ' ' + l.plan.steps.map((s) => s.goal?.title ?? s.title).join(' ');
  return JSON.stringify({ language, mistakes: forTutor(relevant(mistakes, about, 4)), ...(avoid.length ? { alreadyAsked: avoid.slice(0, 12) } : {}), ...studyRecord(l) }).slice(0, 15000);
}
export const gameKey = studyKey;
