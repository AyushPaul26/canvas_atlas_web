import { expect, test } from 'vitest';
import { librarySchema, planSchema } from '../../packages/protocol/src/classroom';
import {
  assisted,
  catalogue,
  correct,
  cueAt,
  cueStart,
  duration,
  explain,
  getSample,
  newLesson,
  readingPlan,
} from '../../apps/web/src/classroom/lessons';
import { blank } from '../../apps/web/src/classroom/store';
test('prepared roadmaps are valid, independent and finish on the last cue', () => {
  const lib = blank();
  for (const item of catalogue) {
    const hit = getSample(item.prompt)!;
    expect(hit.topic).toBe(item.id);
    expect(hit.plan).not.toBe(item.plan);
    lib.lessons.push(newLesson(hit.plan, item.id, item.prompt));
    for (const step of hit.plan.steps) {
      expect(correct(step, step.answer)).toBe(true);
      expect(cueAt(step, duration(step))).toBe(step.cues.length - 1);
      for (let i = 0; i < step.cues.length; i++) expect(cueAt(step, cueStart(step, i))).toBe(i);
    }
  }
  expect(librarySchema.parse(lib)).toEqual(lib);
  expect(getSample('What is the capital of France?')).toBeUndefined();
});
test('square roots, unit checks, exact feedback and intervention records', () => {
  for (let i = 1; i <= 12; i++) {
    const plan = getSample('Square root of ' + i * i)!.plan;
    expect(plan.steps[0].n).toBe(i);
    expect(plan.steps[1].answer).toBe(String(i));
  }
  const p = getSample('√25')!.plan;
  const l = newLesson(p, 'roots', 'test');
  const [, , retry, transfer] = p.steps;
  expect(correct(retry, '18')).toBe(false);
  expect(correct(retry, '6.0')).toBe(true);
  expect(explain(retry, 'why 18?', '', l.model)).toContain('18');
  expect(correct(transfer, '7 metres')).toBe(true);
  expect(correct(transfer, '7 m²')).toBe(false);
  const eq = catalogue.find((c) => c.id === 'algebra')!.plan.steps[1];
  expect(correct(eq, 'x = 5')).toBe(true);
  expect(correct(eq, 'x = 50')).toBe(false);
  expect(correct({ ...transfer, n: 9, answer: '9 m' }, '9 metres')).toBe(true);
  l.attempts[retry.id] = [{ text: '18', correct: false, hinted: false }];
  expect(assisted(l, retry.id)).toBe(false);
  l.chat[retry.id] = [{ q: 'Which units?', a: 'Tiles.' }];
  expect(assisted(l, retry.id)).toBe(false);
  l.attempts[retry.id].push({ text: '', hinted: true, correct: false });
  expect(assisted(l, retry.id)).toBe(true);
  expect(assisted(l, transfer.id)).toBe(false);
  expect(planSchema.safeParse({ ...p, steps: [retry, retry] }).success).toBe(false);
});
test('reading practice always includes a visible gap and its page reference', () => {
  const plan = readingPlan({
    name: 'test.txt',
    pages: ['', 'A cat and a dog. '.repeat(1) + 'a '.repeat(115) + 'Chlorophyll absorbs light for food.'],
  })!;
  expect(plan.steps[0].question).toContain('_____');
  expect(plan.steps[0].n).toBe(2);
  expect(readingPlan({ name: 'empty', pages: [] })).toBeUndefined();
});
