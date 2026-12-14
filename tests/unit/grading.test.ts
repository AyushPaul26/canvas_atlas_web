// Regression tests for the grading findings G1–G6 in docs/superpowers/plans/2026-12-14-codebase-bug-audit.md.
import { describe, expect, test } from 'vitest';
import type { Goal, Input, Reply } from '../../packages/protocol/src/live-classroom';
import type { Step } from '../../packages/protocol/src/classroom';
import {
  activity,
  checkMath,
  initialFrame,
  numbersIn,
  spokenNumbers,
  statesAnswer,
} from '../../packages/teacher/src/live/activities';
import { decide } from '../../packages/teacher/src/live/reducer';
import { correct } from '../../apps/web/src/classroom/lessons';

const goal = (kind: Goal['kind'], value: number): Goal => ({
  kind,
  value,
  title: 'Goal',
  objective: 'Objective',
  evidence: 'Evidence',
  minutes: 3,
});
const answer = (text: string): Input => ({ kind: 'answer', text, method: 'typed' });
const check = (kind: Goal['kind'], value: number, text: string, variable?: number) => {
  const g = goal(kind, value);
  return checkMath(g, { variable: variable ?? initialFrame(g).variable }, text);
};
const model = (verdict: Reply['verdict'], action: Reply['action'], assisted = false): Reply => ({
  action,
  cues: [{ say: 'Model feedback.' }],
  question: 'Model question?',
  why: 'Model reason.',
  verdict,
  assisted,
  marks: [],
});

describe('spoken numbers', () => {
  test.each([
    ['six', '6'],
    ['forty-nine', '49'],
    ['sixty four tiles', '64 tiles'],
    ['a hundred and twenty one', '121'],
    ['one hundred tiles', '100 tiles'],
    ['sixteen', '16'],
    ['someone said', 'someone said'],
  ])('%s → %s', (spoken, digits) => expect(spokenNumbers(spoken)).toBe(digits));
  test('numbers ignore exponents and unit superscripts', () => {
    expect(numbersIn('7 m by 7 m makes 49 m²')).toEqual([7, 7, 49]);
    expect(numbersIn('6² = 36')).toEqual([6, 36]);
  });
});

describe('G1 · a correct answer after two misses is never graded wrong', () => {
  test.each([
    ['square', 36, '6'],
    ['garden', 49, '7 m'],
  ] as const)('%s %d: "%s" asks for evidence instead of offering a choice', (kind, value, text) => {
    const g = goal(kind, value);
    const reply = activity(g, { ...initialFrame(g), repairs: 2 }, answer(text));
    expect(reply.verdict).toBe('unclear');
    expect(reply.action).toBe('clarify');
  });
  test('two real misses still offer a choice', () => {
    const g = goal('square', 36);
    expect(activity(g, { ...initialFrame(g), repairs: 2 }, answer('7')).action).toBe('choice');
  });
});

describe('G2 · wrong explained answers are marked wrong', () => {
  test.each([
    ['square', 36, '7 because 7 x 7 = 49'],
    ['square', 36, '4 rows of 9'],
    ['square', 36, '6 x 6 = 36 so the side is 36'],
    ['square', 64, '9 because 9 x 9 = 81'],
    ['garden', 49, '8 m because 8 x 8 = 64'],
    ['estimate', 50, '6 and 7'],
    ['equation', 3, '6 because 6 + 3 = 9'],
  ] as const)('%s %d: "%s"', (kind, value, text) => expect(check(kind, value, text)).toBe('retry'));
  test('parabola: a wrong count with words', () => expect(check('parabola', 9, '2 real roots', -4)).toBe('retry'));
  test('an explained halving is recognised as halving', () => {
    expect(check('square', 36, '18 because 2 x 18 = 36')).toBe('halved');
    expect(check('square', 36, '2 rows of 18')).toBe('halved');
  });
  test("the model's retry stands when the local check cannot parse the answer", () => {
    const g = goal('square', 36);
    const f = initialFrame(g);
    const reply = decide(g, f, answer('I added up the edges and got seven for each'), model('retry', 'demonstrate'));
    expect(reply.verdict).toBe('retry');
    expect(reply.question).toBe(activity(g, f, answer('7')).question);
  });
  test("the model's retry never overrides an answer that states the expected result", () => {
    const g = goal('square', 36);
    const text = 'my rows had 6 in them and it worked';
    expect(statesAnswer(g, initialFrame(g), text)).toBe(true);
    expect(decide(g, initialFrame(g), answer(text), model('retry', 'demonstrate')).verdict).toBe('unclear');
  });
  test("after two misses the model's retry offers a choice", () => {
    const g = goal('square', 36);
    const f = { ...initialFrame(g), repairs: 2 };
    expect(decide(g, f, answer('I added up the edges and got seven for each'), model('retry', 'explain')).action).toBe(
      'choice',
    );
  });
});

describe('G3 · correct explained answers are accepted', () => {
  test.each([
    ['square', 36, '6 multiplied by itself is 36'],
    ['square', 36, '6 times itself is 36'],
    ['square', 36, '36 = 6 x 6 so each side is 6'],
    ['square', 36, 'each side is 6 because 6 x 6 = 36'],
    ['square', 36, 'the side is 6 since 6 squared is 36'],
    ['square', 36, '√36 = 6 because 6 x 6 = 36'],
    ['square', 36, '6. 6 x 6 = 36'],
    ['square', 121, 'eleven because eleven times eleven is one hundred and twenty one'],
    ['garden', 49, 'seven metres because seven times seven is forty nine'],
    ['estimate', 50, 'between seven and eight because seven squared is forty nine and eight squared is sixty four'],
    ['equation', 3, '5 because 5 + 3 = 8'],
    ['equation', 3, 'x is 5'],
  ] as const)('%s %d: "%s"', (kind, value, text) => expect(check(kind, value, text)).toBe('correct'));
  test.each(['no real roots', 'there are no roots', 'none', 'zero'])('parabola below zero: "%s"', (text) =>
    expect(check('parabola', 9, text, -4)).toBe('correct'),
  );
  test('a bare correct side still asks for a check', () => {
    expect(check('square', 36, "I think it's 6")).toBe('reason');
    expect(check('square', 36, '6 tiles')).toBe('reason');
  });
  test('hesitant answers stay unclear', () => {
    expect(check('square', 36, 'maybe 6')).toBe('unclear');
    expect(check('square', 36, 'not sure')).toBe('unclear');
  });
});

test('G4 · the garden needs a real unit, not the "m" in "makes"', () => {
  expect(check('garden', 49, '7 times 7 makes 49')).toBe('unit');
  expect(check('garden', 49, '7 m by 7 m makes 49 m²')).toBe('correct');
  expect(check('garden', 49, '7 m because 7 × 7 = 49')).toBe('correct');
});

test('G5 · in live mode a wrong attempt counts as help only if the model gave help', () => {
  const g = goal('square', 36);
  const f = initialFrame(g);
  expect(activity(g, f, answer('7')).assisted).toBe(true);
  expect(decide(g, f, answer('7'), model('retry', 'experiment', false)).assisted).toBe(false);
  expect(decide(g, f, answer('7'), model('retry', 'demonstrate', true)).assisted).toBe(true);
});

describe('G6 · the sample lesson checker accepts the same number written differently', () => {
  const step = (visual: Step['visual'], n: number, answer: string, question = 'Question?') =>
    ({ visual, n, answer, question }) as Step;
  test.each([
    [step('tiles', 5, '25'), '25 tiles', true],
    [step('tiles', 5, '25'), 'twenty five', true],
    [step('balance', 3, '5', 'If x + 3 = 8, what is x?'), 'x = 5.', true],
    [step('balance', 3, '5'), 'y = 5', true],
    [step('fraction', 8, '4', 'How many eighths make one half?'), '4/8', true],
    [step('fraction', 8, '4', 'How many eighths make one half?'), '4/6', false],
    [step('fraction', 4, '4', 'What is the denominator of 3/4?'), '4/4', false],
    [step('fraction', 4, '4', 'What is the denominator of 3/4?'), 'four', true],
    [step('balance', 3, '5'), 'x = 50', false],
    [step('earth', 1, 'Spin'), 'spin.', true],
  ])('%#: "%s"', (s, input, expected) => expect(correct(s, input)).toBe(expected));
});
