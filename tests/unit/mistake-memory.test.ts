import { describe, expect, it } from 'vitest';
import { lessonSchema, salvageLibrary, type Lesson } from '../../packages/protocol/src/classroom';
import { gameSchema, WORLDS, type Game, type Round } from '../../packages/protocol/src/game';
import { MOST_MISTAKES, mistakeSchema, type Mistake, type Practice } from '../../packages/protocol/src/mistakes';
import { FRACTION_PROBLEMS, problemFor, show, sumOf } from '../../packages/teacher/src/live/fractions';
import { joinMistakes, practise, relevant, repairsMistake, RULE_MISTAKES } from '../../packages/teacher/src/live/mistakes';
import { MISCONCEPTIONS } from '../../packages/teacher/src/live/misconceptions';
import { knowledgeGraph } from '../../apps/web/src/classroom/memory/graph';
import { flashOf, gameContext, lessonGame, mixGame, mixItems, warmUp, WORLD_WORDS, worldFor } from '../../apps/web/src/classroom/study/game';
import { catalogue, getSample, newLesson } from '../../apps/web/src/classroom/lessons';
import { blank } from '../../apps/web/src/classroom/store';
import { asPlan, emptyTutor } from '../../packages/teacher/src/live/reducer';
import { guidedOutline } from '../../packages/teacher/src/live/activities';

let n = 0;
const id = () => 'm' + ++n;
const wrong: Practice = {
  topic: 'Photosynthesis',
  concept: 'What plants take in',
  question: 'Which gas does a leaf need to make food?',
  said: 'Oxygen',
  correct: false,
  belief: 'Plants take in oxygen to make their food.',
  fix: 'Leaves take in carbon dioxide and give out oxygen.',
  check: { question: 'Which gas does a leaf need to make food?', options: ['Carbon dioxide', 'Oxygen'], answer: 0, why: 'Its carbon becomes sugar.' },
};
const first = practise<Mistake>([], wrong, '2026-12-20', id);
const one = first.mistake!;

describe('the mistake memory', () => {
  it('keeps the belief behind a wrong answer, and knows it again in other words', () => {
    expect(first.outcome).toBe('new');
    expect(mistakeSchema.parse(one)).toMatchObject({ status: 'open', wrong: 1, streak: 0, said: 'Oxygen' });
    const again = practise(first.list, { ...wrong, belief: 'A plant takes in oxygen to make food' }, '2026-12-22', id);
    expect(again).toMatchObject({ outcome: 'again', mistake: { id: one.id, wrong: 2, first: '2026-12-20', last: '2026-12-22' } });
    expect(again.list).toHaveLength(1);
    // Another idea in the same lesson is another mistake.
    const other = practise(first.list, { ...wrong, concept: 'Where food is made', belief: 'Roots make the food of a plant from soil.' }, '2026-12-22', id);
    expect(other).toMatchObject({ outcome: 'new' });
    expect(other.list).toHaveLength(2);
  });
  it('is mastered only by two right answers in a row aimed at it, and opens again when it returns', () => {
    const right = { ...wrong, correct: true, said: 'Carbon dioxide', target: one.id };
    // Right about something else, or just after being shown: no progress.
    expect(practise(first.list, { ...right, target: undefined }, '2026-12-21', id).outcome).toBe('none');
    expect(practise(first.list, { ...right, assisted: true }, '2026-12-21', id).outcome).toBe('none');
    const half = practise(first.list, right, '2026-12-21', id);
    expect(half).toMatchObject({ outcome: 'progress', mistake: { streak: 1, status: 'open' } });
    // A wrong answer in between starts the count again.
    expect(practise(half.list, { ...wrong, target: one.id }, '2026-12-21', id).mistake).toMatchObject({ streak: 0, wrong: 2 });
    const done = practise(half.list, right, '2026-12-22', id);
    expect(done).toMatchObject({ outcome: 'mastered', mistake: { status: 'mastered', mastered: '2026-12-22' } });
    expect(relevant(done.list, 'photosynthesis')).toEqual([]);
    const back = practise(done.list, wrong, '2026-12-30', id);
    expect(back).toMatchObject({ outcome: 'again', mistake: { status: 'open', streak: 0 } });
    expect(back.mistake).not.toHaveProperty('mastered');
  });
  it('does not blame a remembered mistake for another wrong idea', () => {
    const other = practise(first.list, { ...wrong, target: one.id, belief: 'Plants eat soil through their roots.', said: 'Soil' }, '2026-12-21', id);
    expect(other).toMatchObject({ outcome: 'new', mistake: { wrong: 1 } });
    expect(other.list.find((m) => m.id === one.id)).toMatchObject({ wrong: 1 });
    // Numbers tell ideas apart.
    const war = (k: number) => ({ ...wrong, concept: 'World War ' + k, belief: 'World War ' + k + ' began in 1950.' });
    const two = practise(practise<Mistake>([], war(1), '2026-12-21', id).list, war(2), '2026-12-21', id);
    expect(two.list).toHaveLength(2);
  });
  it('knows when an answer in the student’s own words repairs a mistake', () => {
    const asked = 'Which gas does the leaf take in to make food?';
    expect(repairsMistake(one, asked, 'Carbon dioxide, not oxygen')).toBe(true);
    expect(repairsMistake(one, asked, 'It takes in oxygen')).toBe(false);
    expect(repairsMistake(one, asked, 'I think so, yes')).toBe(false);
    expect(repairsMistake(one, 'When did the Bastille fall?', 'Carbon dioxide')).toBe(false);
  });
  it('makes the bonus round from what the rounds taught, with facts and myths nearly even', () => {
    const round = (n: number): Round => ({ kind: 'choose', concept: 'C' + n, question: 'Q' + n, why: 'Fact ' + n + '.', answer: 0, options: [{ text: 'a' }, { text: 'b', belief: 'Myth ' + n + '.' }, { text: 'c', belief: 'Myth ' + n + ' again.' }] });
    const game: Game = { title: 'T', world: 'plant', mission: 'm', win: 'w', rounds: [round(1), round(2), round(3)] };
    const cards = flashOf(game)!;
    expect(cards).toHaveLength(7);
    expect(cards.filter((c) => c.fact)).toHaveLength(3);
    expect(cards.every((c) => c.fact === c.text.startsWith('Fact'))).toBe(true);
    expect(flashOf({ ...game, rounds: [round(1)] })).toBeUndefined();
    const own = [1, 2, 3, 4].map((n) => ({ text: 'Own ' + n, fact: n < 3 }));
    expect(flashOf({ ...game, flash: own })).toEqual(expect.arrayContaining(own));
    expect(flashOf({ ...game, flash: own.map((c) => ({ ...c, fact: true })) })).toEqual(cards);
  });
  it('claims nothing about the student without a belief, and never grows without end', () => {
    expect(practise([], { ...wrong, belief: undefined }, '2026-12-20', id)).toMatchObject({ outcome: 'none', list: [] });
    const full = Array.from({ length: MOST_MISTAKES }, (_, i): Mistake => ({ ...one, id: 'x' + i, status: i === 7 ? 'mastered' : 'open', belief: 'Belief number ' + i }));
    const { list } = practise(full, wrong, '2026-12-20', id);
    expect(list).toHaveLength(MOST_MISTAKES);
    expect(list.some((m) => m.id === 'x7')).toBe(false);
  });
  it('finds the mistakes that matter for a topic, and only those', () => {
    const war: Mistake = { ...one, id: 'war', topic: 'French Revolution', concept: 'Causes', belief: 'It began because of one battle.', fix: 'Debt, hunger and unequal rights built up.' };
    const list = [war, one];
    expect(relevant(list, 'How do plants make food?').map((m) => m.id)).toEqual([one.id]);
    expect(relevant(list, 'The French Revolution').map((m) => m.id)).toEqual(['war']);
    expect(relevant(list, 'Quadratic equations')).toEqual([]);
  });
  it('joins two copies of a list by the later state, and survives a damaged library', () => {
    const later = { ...one, wrong: 3, last: '2026-12-24' };
    expect(joinMistakes([one], [later])).toEqual([later]);
    expect(joinMistakes([later], [one])).toEqual([later]);
    const { library } = salvageLibrary({ ...blank(), lessons: [{ broken: true }], mistakes: [one, { id: 'bad' }] }, blank);
    expect(library.mistakes).toEqual([one]);
  });
  it('words every misconception the maths rules know', () => {
    expect(Object.keys(RULE_MISTAKES).sort()).toEqual(Object.keys(MISCONCEPTIONS).sort());
  });
});

const guided = (topic: string): Lesson => {
  const l = newLesson(asPlan(guidedOutline(topic, [])), 'custom', topic);
  return lessonSchema.parse({ ...l, tutor: emptyTutor() });
};
describe('the quiz game without AI', () => {
  it('is made for every guided and prepared lesson, with a right answer that is right', () => {
    const lessons = [
      ...['Fractions', 'Square roots', 'Equations', 'Quadratics', 'Why do we have day and night?'].map(guided),
      ...catalogue.map((c) => {
        const found = getSample(c.prompt)!;
        return { ...newLesson(found.plan, found.topic, c.prompt), done: true };
      }),
    ];
    for (const l of lessons) {
      const game = lessonGame(l, []);
      expect(game, l.plan.title).toBeDefined();
      expect(gameSchema.safeParse(game).error, l.plan.title).toBeUndefined();
      expect(new Set(game!.rounds.map((r) => r.question)).size).toBe(game!.rounds.length);
    }
  });
  it('asks fractions with the wrong answers students really give', () => {
    for (let value = 1; value <= FRACTION_PROBLEMS.length; value++) {
      const l = guided('Fractions');
      l.plan.steps[0].goal!.value = value;
      const r = lessonGame(l, [])!.rounds[0];
      if (r.kind !== 'choose') throw Error('Expected a choice.');
      expect(r.options[r.answer].text).toBe(show(sumOf(problemFor(value))));
      expect(r.options.some((o) => o.belief === RULE_MISTAKES['fractions.add-denominators'].belief)).toBe(true);
      expect(r.options[r.answer].belief).toBeUndefined();
    }
  });
  it('starts from the learner’s own mistakes on the topic', () => {
    const m: Mistake = { ...one, topic: 'Fractions', concept: 'Adding fractions', belief: 'Add the bottoms too.', fix: 'Only the tops add.', check: undefined };
    const r = lessonGame(guided('Fractions'), [m])!.rounds[0];
    expect(r.target).toBe(m.id);
    if (r.kind !== 'choose') throw Error('Expected a choice.');
    expect(r.options[r.answer].text).toBe(m.fix);
  });
  it('warms up on the question that was missed, then on the idea itself', () => {
    const r = warmUp([one])!.rounds[0];
    expect(r).toMatchObject({ target: one.id, question: wrong.question });
    if (r.kind !== 'choose') throw Error('Expected a choice.');
    expect(r.options[r.answer].text).toBe('Carbon dioxide');
    expect(warmUp([{ ...one, streak: 1 }])!.rounds[0].question).not.toBe(wrong.question);
    expect(warmUp([])).toBeUndefined();
  });
  it('picks a world that fits, and mixes answers without changing which is right', () => {
    expect(Object.keys(WORLD_WORDS).sort()).toEqual([...WORLDS].sort());
    for (const [topic, world] of [
      ['Photosynthesis', 'plant'],
      ['How the heart pumps blood', 'heart'],
      ['Ohm’s law and electric current', 'circuit'],
      ['Newton’s laws of motion', 'rocket'],
      ['Acids and bases', 'flask'],
      ['The French Revolution', 'castle'],
      ['Adding fractions', 'bridge'],
      ['Poetry', 'quest'],
    ])
      expect(worldFor(topic), topic).toBe(world);
    const game = warmUp([one, { ...one, id: 'z', streak: 1 }])!;
    const mixed = mixGame(game);
    mixed.rounds.forEach((r, i) => {
      const was = game.rounds[i];
      if (r.kind === 'choose' && was.kind === 'choose') expect(r.options[r.answer].text).toBe(was.options[was.answer].text);
    });
    const items = ['a', 'b', 'c', 'd'].map((text) => ({ text }));
    for (const salt of ['', 'x', 'y', 'z']) expect(mixItems(items, salt)).not.toEqual(items);
  });
  it('gives the AI the mistakes before anything long', () => {
    const l = guided('Fractions');
    const m = { ...one, topic: 'Fractions', concept: 'Adding fractions' };
    const context = gameContext(l, [m], ['What is 1/2 + 1/3?']);
    expect(context.indexOf(m.id)).toBeLessThan(200);
    expect(JSON.parse(context)).toMatchObject({ mistakes: [{ id: m.id, believed: m.belief }], alreadyAsked: ['What is 1/2 + 1/3?'] });
  });
});

describe('the knowledge graph', () => {
  it('places every topic, idea and mistake without overlap, and marks what needs work', () => {
    const mistakes = Array.from({ length: 26 }, (_, i): Mistake => ({
      ...one,
      id: 'g' + i,
      topic: ['Photosynthesis', 'Adding fractions', 'The French Revolution', 'Ohm’s law', 'The water cycle', 'Newton’s laws'][i % 6],
      concept: 'An idea with a longer name ' + (i % 13),
      status: i % 4 ? 'open' : 'mastered',
      streak: i % 3 ? 0 : 1,
    }));
    const { nodes, edges, box } = knowledgeGraph([], mistakes);
    for (const a of nodes)
      for (const b of nodes)
        if (a !== b) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, a.label + ' / ' + b.label).toBe(true);
    for (const e of edges) expect(nodes.some((x) => x.id === e.from) && nodes.some((x) => x.id === e.to)).toBe(true);
    expect(nodes.every((x) => x.x > box[0] && x.x < box[0] + box[2])).toBe(true);
    expect(nodes.filter((x) => x.kind === 'mistake')).toHaveLength(26);
    expect(nodes.find((x) => x.kind === 'topic')!.state).not.toBe('known');
  });
  it('starts with only the learner', () => {
    expect(knowledgeGraph([], []).nodes.map((x) => x.kind)).toEqual(['you']);
  });
});
