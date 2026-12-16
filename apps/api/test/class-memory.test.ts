import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClassMemory, studentSpace } from '../src/memory/classroom.ts';
import { guidedOutline } from '../../../packages/teacher/src/live/activities.ts';
import type { Goal } from '../../../packages/protocol/src/live-classroom.ts';
import { fakeMemory } from './fake-memory.ts';

const fraction = (value: number): Goal => ({
  kind: 'fraction',
  value,
  title: 'Fractions',
  objective: 'Add two fractions.',
  evidence: 'Explain matching pieces.',
  minutes: 3,
});

// The buildathon demo: a wrong answer is saved with the misconception behind it; days later the tutor opens with a
// question aimed at that mistake; after two right answers it is marked mastered and stops coming up.
test('save, return, retrieve and continue: a misconception is remembered, targeted and retired', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-class-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fake = fakeMemory();
  const memory = await ClassMemory.open(fake.backend, dir);
  const riya = await memory.addStudent('Riya (test)');
  const space = studentSpace(riya.id);

  // Day 1: save. The answer and the misconception are saved with the student's own words and the date.
  const day1 = await memory.attempt(riya.id, {
    goal: fraction(1),
    answer: '2/5 because I added the tops and the bottoms',
    at: new Date('2026-12-15T10:00:00Z'),
  });
  assert.equal(day1.result, 'retry');
  assert.equal(day1.misconception?.id, 'fractions.add-denominators');
  const held = fake.spaces.get(space)!;
  assert.deepEqual(
    held.map((m) => m.labels.kind),
    ['attempt', 'misconception'],
  );
  assert.match(held[0].text, /On 2026-12-15 .*"2\/5 because I added the tops and the bottoms"/);
  assert.match(
    held[1].text,
    /^Open misconception, first seen on 2026-12-15: the student adds the bottom numbers .* \(they answered 1\/2 \+ 1\/3 = 2\/5\)\.$/,
  );
  assert.equal(fake.spaces.size, 1, 'nothing is written outside the student space');

  // Days later: return and retrieve. The briefing brings the misconception back, and it picks the first question.
  const later = await memory.session(riya.id, 'fractions');
  assert.match(later.briefing, /adds the bottom numbers/);
  assert.deepEqual(later.recall, {
    misconception: 'fractions.add-denominators',
    label: 'Adds the denominators',
    problem: '1/2 + 1/3',
    answer: '2/5',
    said: '2/5 because I added the tops and the bottoms',
    when: '15 December',
  });
  const plan = guidedOutline('Fractions', [], later.recall);
  assert.equal(plan.goals[0].value, 2, 'the session opens on 1/4 + 1/4, aimed at adding denominators');
  assert.match(plan.goals[0].objective, /Last time you wrote 1\/2 \+ 1\/3 = 2\/5/);

  // Continue: two right answers in a row retire the misconception with correct(); the old note stays in history.
  const first = await memory.attempt(riya.id, { goal: fraction(2), answer: '1/2 because two quarters make a half' });
  assert.deepEqual([first.result, first.mastered], ['correct', []]);
  const second = await memory.attempt(riya.id, { goal: fraction(3), answer: '1/2' });
  assert.deepEqual(
    second.mastered.map((m) => m.id),
    ['fractions.add-denominators'],
  );
  await Promise.all(memory.pending);
  assert.equal(fake.corrections.length, 1);
  assert.match(
    fake.corrections[0].text,
    /^Mastered on \d{4}-\d{2}-\d{2}: the student no longer adds the bottom numbers/,
  );
  assert.equal(held.find((m) => m.id === fake.corrections[0].id)?.status, 'corrected', 'the earlier note is kept');
  const after = await memory.session(riya.id, 'fractions');
  assert.equal(after.recall, undefined, 'a mastered mistake stops coming up');
  assert.doesNotMatch(after.briefing, /Open misconception/);
  assert.match(after.briefing, /Mastered on/);

  // A wrong answer for another reason does not reopen the mastered one.
  const slip = await memory.attempt(riya.id, { goal: fraction(1), answer: '7/12' });
  assert.deepEqual([slip.result, slip.misconception, slip.open], ['retry', undefined, []]);

  // The teacher view counts each misconception across the batch.
  const arjun = await memory.addStudent('Arjun (test)');
  await memory.attempt(arjun.id, { goal: fraction(1), answer: '2/5' });
  await memory.attempt(arjun.id, { goal: fraction(4), answer: '2/4' });
  const view = memory.overview();
  assert.deepEqual(
    view.common.map((c) => [c.id, c.open, c.mastered]),
    [
      ['fractions.add-denominators', ['Arjun (test)'], ['Riya (test)']],
      ['fractions.add-numerators-only', ['Arjun (test)'], []],
    ],
  );
  assert.equal(view.students.find((s) => s.id === riya.id)?.mastered[0].correction, 'done');

  // The class survives a restart, and "forget" erases the student's space and records for good.
  const reopened = await ClassMemory.open(fake.backend, dir);
  assert.equal(reopened.overview().students.length, 2);
  assert.equal(await reopened.forget(riya.id), true);
  assert.deepEqual(fake.forgotten, [space]);
  assert.equal(reopened.student(riya.id), undefined);
  assert.equal(reopened.overview().common.find((c) => c.id === 'fractions.add-denominators')?.mastered.length, 0);
});

test('square roots: halving is remembered as a misconception too', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-class-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fake = fakeMemory();
  const memory = await ClassMemory.open(fake.backend, dir);
  const s = await memory.addStudent('Test student');
  const goal: Goal = {
    kind: 'square',
    value: 36,
    title: 'Square',
    objective: 'Find the side.',
    evidence: 'Explain.',
    minutes: 3,
  };
  const r = await memory.attempt(s.id, { goal, answer: 'I divided 36 by 2' });
  assert.equal(r.misconception?.id, 'square-roots.halving');
  assert.equal(
    (await memory.session(s.id, 'square roots')).recall?.label,
    'Halves the area instead of finding equal sides',
  );
});

// Mastery means right answers in a row. A wrong answer in between breaks the streak even when it shows a different
// mistake, or none the rules recognise (found in a review on 16 December 2026: it used to be marked mastered).
test('any wrong answer breaks the mastery streak', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-class-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const memory = await ClassMemory.open(fakeMemory().backend, dir);
  const answer = async (id: string, value: number, text: string) =>
    memory.attempt(id, { goal: fraction(value), answer: text });

  for (const [name, wrong, mistake] of [
    ['Riya (test)', '1/6', 'fractions.multiply-instead'], // 1/2 + 1/3 = 1/6: a different mistake
    ['Asha (test)', '7/9', undefined], // a wrong answer the rules do not recognise
  ] as const) {
    const s = await memory.addStudent(name);
    assert.equal((await answer(s.id, 1, '2/5')).misconception?.id, 'fractions.add-denominators');
    assert.deepEqual((await answer(s.id, 2, '1/2')).mastered, []);
    const between = await answer(s.id, 1, wrong);
    assert.equal(between.result, 'retry');
    assert.equal(between.misconception?.id, mistake);
    // One right answer after the wrong one is not yet two in a row.
    assert.deepEqual((await answer(s.id, 2, '1/2')).mastered, []);
    assert.ok(
      memory
        .overview()
        .students.find((x) => x.id === s.id)!
        .open.some((o) => o.id === 'fractions.add-denominators'),
    );
    // The second right answer in a row is, for every mistake still open in the topic.
    assert.deepEqual(
      (await answer(s.id, 3, '1/2')).mastered.map((m) => m.id),
      ['fractions.add-denominators', ...(mistake ? [mistake] : [])],
    );
  }
  // Retiring a mastered mistake finishes in the background; let it save before the folder is removed.
  await Promise.all(memory.pending);
});
