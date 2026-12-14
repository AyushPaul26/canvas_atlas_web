import { describe, expect, test } from 'vitest';
import type { Goal, Input } from '../../packages/protocol/src/live-classroom';
import {
  checkFraction,
  problemFor,
  statedFraction,
  statesSum,
  writtenFractions,
} from '../../packages/teacher/src/live/fractions';
import { activity, guidedOutline, initialFrame, subjectFor } from '../../packages/teacher/src/live/activities';
import { boardChange, decide } from '../../packages/teacher/src/live/reducer';
import { diagnose, topicOf } from '../../packages/teacher/src/live/misconceptions';

const half_third = problemFor(1),
  quarters = problemFor(2);
const goal = (value: number): Goal => ({
  kind: 'fraction',
  value,
  title: 'Fractions',
  objective: 'Add two fractions.',
  evidence: 'Explain.',
  minutes: 3,
});
const answer = (text: string): Input => ({ kind: 'answer', text, method: 'typed' });

describe('reading a fraction answer', () => {
  test.each([
    ['2/5 because I added the tops and the bottoms', [2, 5]],
    ['1/2 + 1/3 = 2/5', [2, 5]],
    ["it's 5/6 since 3/6 + 2/6 = 5/6", [5, 6]],
    ['five sixths', [5, 6]],
    ['a half because two quarters make a half', [1, 2]],
    ['5 over 6', [5, 6]],
    ['1', [1, 1]],
  ] as const)('"%s"', (text, value) => expect(statedFraction(text)).toEqual(value));
  test('spoken parts become written fractions', () => {
    expect(writtenFractions('3 quarters and a third')).toBe('3/4 and 1/3');
  });
});

describe('grading 1/2 + 1/3 and naming the misconception', () => {
  test.each([
    ['5/6', 'correct', undefined],
    ['10/12', 'correct', undefined],
    ['2/5', 'retry', 'fractions.add-denominators'],
    ['2/3', 'retry', 'fractions.add-numerators-only'],
    ['2/6', 'retry', 'fractions.unscaled-numerators'],
    ['1/6', 'retry', 'fractions.multiply-instead'],
    ['7/12', 'retry', undefined],
    ['maybe 5/6', 'unclear', undefined],
    ['I am not sure', 'unclear', undefined],
  ])('"%s" → %s %s', (text, status, misconception) => {
    const r = checkFraction(half_third, text);
    expect([r.status, r.misconception]).toEqual([status, misconception]);
  });
  test('a simplified wrong sum still shows adding the denominators: 1/4 + 1/4 = 1/4', () => {
    expect(checkFraction(quarters, '1/4').misconception).toBe('fractions.add-denominators');
    expect(checkFraction(quarters, '2/4').status).toBe('correct');
  });
  test('the model may never mark an answer wrong that states the sum', () => {
    expect(statesSum(half_third, 'I got five sixths')).toBe(true);
    expect(statesSum(half_third, 'two fifths')).toBe(false);
    expect(statesSum(problemFor(6), 'it makes 1 whole')).toBe(true);
  });
});

describe('guided fraction practice', () => {
  test('"Fractions" and written sums open guided fraction practice; other fraction topics do not', () => {
    expect(['Fractions', 'adding fractions', 'add 1/2 and 1/3', '1/2 + 1/3'].map(subjectFor)).toEqual(
      Array(4).fill('fraction'),
    );
    expect(subjectFor('equivalent fractions')).toBe('');
  });
  test('a remembered misconception decides the first question and the opening words', () => {
    const plan = guidedOutline('Fractions', [], {
      misconception: 'fractions.add-denominators',
      label: 'Adds the denominators',
      problem: '1/2 + 1/3',
      answer: '2/5',
      said: 'I added the tops and the bottoms',
      when: '15 December',
    });
    expect(plan.goals.map((g) => g.value)).toEqual([2, 3, 1]);
    expect(plan.reason).toBe(
      'Atlas remembers from 15 December: you wrote 1/2 + 1/3 = 2/5 and said “I added the tops and the bottoms”. Today starts with that idea.',
    );
    const opening = activity(plan.goals[0], initialFrame(plan.goals[0]), { kind: 'start', text: '', method: 'typed' });
    expect(opening.cues[0].say).toBe('Last time you wrote 1/2 + 1/3 = 2/5. Let’s test it: what is 1/4 + 1/4?');
    expect(guidedOutline('Fractions', []).goals.map((g) => g.value)).toEqual([1, 4, 7]);
  });
  test('a repair names the mistake and cuts the strips into matching pieces', () => {
    const g = goal(1);
    const r = activity(g, initialFrame(g), answer('2/5'));
    expect([r.verdict, r.action, r.board]).toEqual(['retry', 'demonstrate', { variable: 6 }]);
    expect(r.cues[0].say).toMatch(/You added the bottom numbers too: 2 \+ 3 = 5/);
    expect(boardChange(g, r)).toEqual({ variable: 6 });
    expect(activity(g, initialFrame(g), answer('5/6')).verdict).toBe('correct');
  });
  test('a live model can never mark a correct sum wrong or a known mistake right', () => {
    const g = goal(1);
    const f = initialFrame(g);
    const model = (verdict: 'correct' | 'retry') =>
      decide(g, f, answer('I got five sixths by using sixths'), {
        action: verdict === 'correct' ? 'advance' : 'demonstrate',
        cues: [{ say: 'Model.' }],
        question: 'Q?',
        why: 'Why.',
        verdict,
        assisted: false,
        marks: [],
      });
    expect(model('retry').verdict).toBe('correct');
    expect(
      decide(g, f, answer('2/5'), {
        action: 'advance',
        cues: [{ say: 'Model.' }],
        question: 'Q?',
        why: 'Why.',
        verdict: 'correct',
        assisted: false,
        marks: [],
      }).verdict,
    ).toBe('retry');
  });
  test('misconceptions and topics for memory labels', () => {
    expect(diagnose(goal(1), { variable: 1 }, '2/5')).toBe('fractions.add-denominators');
    expect(topicOf(goal(1))).toBe('fractions');
  });
});
