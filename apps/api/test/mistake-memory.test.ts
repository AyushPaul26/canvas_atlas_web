import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gameSchema } from '../../../packages/protocol/src/game.ts';
import type { Practice } from '../../../packages/protocol/src/mistakes.ts';
import { ClassMemory, studentSpace } from '../src/memory/classroom.ts';
import { checkMistake, mistakeInstructions } from '../src/teaching/mistakes.ts';
import { tidyGame } from '../src/teaching/tidy-game.ts';
import { finishLesson } from '../src/providers.ts';
import { fakeMemory } from './fake-memory.ts';

const wrong: Practice = {
  topic: 'Photosynthesis',
  concept: 'What plants take in',
  question: 'Which gas does a leaf need to make food?',
  said: 'Oxygen',
  correct: false,
  belief: 'Plants take in oxygen to make their food.',
  fix: 'Leaves take in carbon dioxide and give out oxygen.',
};
const at = (day: number) => new Date('2026-12-' + day + 'T10:00:00Z');

test('a mistake in any topic is remembered in Geniffy, brought back, mastered and corrected', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-class-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fake = fakeMemory();
  const memory = await ClassMemory.open(fake.backend, dir);
  const [riya, arjun] = [await memory.addStudent('Riya (test)'), await memory.addStudent('Arjun (test)')];

  const noted = await memory.practice(riya.id, wrong, at(15));
  assert.equal(noted.outcome, 'new');
  const id = noted.mistake!.id;
  const held = fake.spaces.get(studentSpace(riya.id))!;
  assert.deepEqual(held.map((m) => m.labels.kind), ['attempt', 'misconception']);
  assert.match(held[1].text, /the student believes that “Plants take in oxygen/);
  assert.ok(!held[0].text.includes('believes'), 'the attempt is history only');

  // Days later: the topic's briefing and the list both bring it back, for this student only.
  const later = await memory.session(riya.id, 'open', 'How do plants make food?');
  assert.match(later.briefing, /How do plants make food\?.*[\s\S]*take in oxygen/);
  assert.equal(memory.mistakes(riya.id)[0].id, id);
  assert.deepEqual(memory.mistakes(arjun.id), []);

  // An invented id aims at nothing. Two right answers aimed at the mistake master it.
  const right = { ...wrong, correct: true, said: 'Carbon dioxide', belief: undefined, fix: undefined, target: id };
  assert.equal((await memory.practice(riya.id, { ...right, target: 'made-up' }, at(17))).outcome, 'none');
  assert.equal((await memory.practice(riya.id, right, at(17))).outcome, 'progress');
  await memory.practice(arjun.id, { ...wrong, belief: 'A plant breathes in oxygen for food.' }, at(17));
  const common = memory.overview().common;
  assert.equal(common.length, 1, 'the same idea is one row for the teacher');
  assert.deepEqual(common[0].open, ['Riya (test)', 'Arjun (test)']);
  assert.equal((await memory.practice(riya.id, right, at(18))).outcome, 'mastered');
  await Promise.all(memory.pending);
  assert.match(await memory.remembers(riya.id), /Mastered on 2026-12-18/);
  assert.doesNotMatch(await memory.remembers(riya.id), /Open misconception/);
  const row = memory.overview().students[0].mastered[0];
  assert.deepEqual([row.id, row.correction], [id, 'done']);

  // Kept after a restart, and gone when the student is forgotten.
  const reopened = await ClassMemory.open(fake.backend, dir);
  assert.equal(reopened.mistakes(riya.id)[0].status, 'mastered');
  await reopened.forget(riya.id);
  assert.deepEqual(reopened.mistakes(riya.id), []);
});

test('a mistake the maths rules know stays one record, whether a lesson or the game finds it', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-class-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const memory = await ClassMemory.open(fakeMemory().backend, dir);
  const s = await memory.addStudent('Riya (test)');
  const goal = { kind: 'fraction' as const, value: 1, title: 'Fractions', objective: 'Add.', evidence: 'Explain.', minutes: 3 };
  const game = { topic: 'Fractions', concept: 'Adding fractions', question: 'What is 1/2 + 1/3?', said: '2/5', correct: false };
  const first = await memory.practice(s.id, { ...game, belief: 'To add fractions, add the tops and add the bottoms.', fix: 'No.' });
  assert.deepEqual([first.outcome, first.mistake?.id], ['new', 'rule:fractions.add-denominators']);
  await memory.attempt(s.id, { goal, answer: '2/5' });
  assert.equal(memory.mistakes(s.id).length, 1);
  assert.equal(memory.mistakes(s.id)[0].wrong, 2);
  // A right answer in the lesson and one in the game master it together.
  await memory.attempt(s.id, { goal, answer: '5/6' });
  const done = await memory.practice(s.id, { ...game, said: '5/6', correct: true, target: 'rule:fractions.add-denominators' });
  assert.equal(done.outcome, 'mastered');
  await Promise.all(memory.pending);
});

test('a class saved before this version opens unchanged', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-class-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const student = { id: 'a1b2c3d4e5f6', name: 'Riya', created: 1 };
  await writeFile(join(dir, 'class.json'), JSON.stringify({ batch: { id: 'a1b2c3d4e5f6', name: 'Demo batch' }, students: [student], records: {} }));
  const memory = await ClassMemory.open(fakeMemory().backend, dir);
  assert.deepEqual(memory.mistakes(student.id), []);
});

test('the AI hears about mistakes only when there are some, and a faulty report never costs the turn', () => {
  const goal = { kind: 'open' as const, value: 1, title: 'Leaves', objective: 'Explain.', evidence: 'Says it.', minutes: 3 };
  const command = { goal, event: { kind: 'answer', text: 'Oxygen', method: 'typed' } } as never;
  const known = JSON.stringify({ area: 'science', mistakes: [{ id: 'm1', believed: 'x', true: 'y' }] });
  assert.equal(mistakeInstructions({ task: 'outline', context: '{}' }), '');
  assert.match(mistakeInstructions({ task: 'outline', context: known }), /context\.mistakes/);
  assert.match(mistakeInstructions({ task: 'turn', context: known, command }), /"recalled".*"mistake"/s);
  assert.doesNotMatch(mistakeInstructions({ task: 'turn', context: '{}', command }), /recalled/);
  const mistake = { concept: 'Gases', believed: 'Plants need oxygen for food.', fix: 'They need carbon dioxide.' };
  assert.deepEqual(checkMistake({ verdict: 'retry', mistake }), { verdict: 'retry', mistake });
  assert.deepEqual(checkMistake({ verdict: 'correct', mistake, recalled: 'm1' }), { verdict: 'correct', recalled: 'm1' });
  assert.deepEqual(checkMistake({ verdict: 'retry', mistake: 'oxygen', recalled: 4 }), { verdict: 'retry' });
});

test('a nearly right game is repaired, a bad round is dropped and an empty game is refused', () => {
  const round = (answer: unknown, more = {}) => ({
    kind: 'choose', concept: 'Gases', question: 'What does the leaf take in? ' + JSON.stringify(answer), why: 'It builds sugar.', answer,
    options: [{ text: 'Carbon dioxide', icon: '💨', happens: 'It grows.', belief: '' }, { text: 'Oxygen', icon: 'oxygen', happens: 'It wilts.', belief: 'Students think that plants eat oxygen.', extra: 1 }],
    ...more,
  });
  const game = gameSchema.parse(
    tidyGame({
      game: {
        title: 'Save the leaf', world: 'garden', mission: 'Keep it alive.', win: 'It flowers!',
        flash: [{ text: 'Leaves make sugar.', fact: true }, { statement: 'Plants eat soil.', fact: false },
          { text: 'No verdict.' }, { text: 'x'.repeat(141), fact: true }, 'loose'],
        rounds: [
          round(0, { target: 'm1' }), round('B', { target: 'NOT AN ID!' }), round('Carbon dioxide'), round(7), { question: 'Broken' },
          { kind: 'order', concept: 'Steps', question: 'Put them in order.', items: ['Light', 'Water', 'Sugar'], why: 'That is the path.' },
        ],
      },
    }),
  );
  assert.equal(game.world, 'quest');
  assert.deepEqual(game.flash, [{ text: 'Leaves make sugar.', fact: true }, { text: 'Plants eat soil.', fact: false }]);
  assert.deepEqual(game.rounds.map((r) => (r.kind === 'choose' ? r.answer : r.kind)), [0, 1, 0, 'order']);
  assert.deepEqual(game.rounds.map((r) => r.target), ['m1', undefined, undefined, undefined]);
  const [first] = game.rounds;
  assert.ok(first.kind === 'choose' && !first.options[1].icon && first.options[1].belief === 'Plants eat oxygen.');
  const input = { task: 'game' as const, model: 'auto', prompt: 'x', context: '{}' };
  assert.throws(() => finishLesson(input, '{"rounds":[]}', { requested: 'm' }), /could not be written/);
  assert.throws(() => finishLesson(input, 'Sorry', { requested: 'm' }), /could not be written/);
});
