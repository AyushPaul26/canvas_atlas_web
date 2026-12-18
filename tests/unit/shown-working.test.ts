// Answers that show their working are graded by what the student concludes, not by the first number they write.
import { describe, expect, test } from 'vitest';
import type { Goal } from '../../packages/protocol/src/live-classroom';
import { checkFraction, problemFor } from '../../packages/teacher/src/live/fractions';
import { activity, checkMath, initialFrame, subjectFor } from '../../packages/teacher/src/live/activities';
import { diagnose } from '../../packages/teacher/src/live/misconceptions';
import { getSample } from '../../apps/web/src/classroom/lessons';

const goal = (kind: Goal['kind'], value: number): Goal => ({
  kind,
  value,
  title: 'Goal',
  objective: 'Objective',
  evidence: 'Evidence',
  minutes: 3,
});
const check = (kind: Goal['kind'], value: number, text: string, variable = 0) =>
  checkMath(goal(kind, value), { variable }, text);

describe('fractions', () => {
  test.each([
    [1, '1/2 + 1/3 is 5/6'],
    [1, '1/2 and 1/3 makes 5/6'],
    [1, '1/2 plus 1/3 equals 5/6'],
    [1, '3/6 and 2/6 make 5/6'],
    [1, '3/6 + 2/6 is 5/6'],
    [1, '3/6 + 2/6 = 5/6'],
    [1, 'half is 3/6 and a third is 2/6 so 5/6'],
    [1, 'a half is 3/6, a third is 2/6, so it is 5/6'],
    [1, 'I made them sixths: 3/6 and 2/6, so 5/6'],
    [1, '6 is the common denominator so 5/6'],
    [1, 'the common denominator is 6, 5/6'],
    [1, 'I cut both into 6 pieces and got 5/6'],
    [1, '2 sixths and 3 sixths gives 5 sixths'],
    [1, '5/6 because half is 3/6 and a third is 2/6'],
    [1, '5/6. 1/2 = 3/6 and 1/3 = 2/6'],
    [1, '5/6, not 2/5'],
    [1, 'not 2/5, it is 5/6'],
    [1, "it's 5/6 since 3/6 + 2/6 = 5/6"],
    [1, '3/6, 2/6, 5/6'],
    [1, '5 out of 6'],
    [1, '0.83'],
    [1, '5/6 is the answer'],
    [1, 'I got 5/6 which is more than 1/2'],
    [1, 'so the total is 5/6'],
    [2, '0.5'],
    [2, '.5'],
    [2, '50%'],
    [2, 'half'],
    [2, 'it is half'],
    [2, 'a half because two quarters make a half'],
    [4, '1/2 is 2/4 so 3/4'],
    [4, '2/4 + 1/4 is 3/4'],
    [4, '0.75'],
    [4, '75%'],
    [6, '1'],
    [6, '1/2 and 1/2 is 1 whole'],
    [6, '2/2 = 1'],
    [7, '1/4 is 2/8, so 5/8'],
    [7, '0.625'],
  ])('problem %i: "%s" is right and records no misconception', (value, text) => {
    expect(checkFraction(problemFor(value), text).status).toBe('correct');
    expect(diagnose(goal('fraction', value), { variable: 1 }, text)).toBeUndefined();
  });
  test.each([
    [1, '2/5 because 1+1=2 and 2+3=5', 'fractions.add-denominators'],
    [1, '1+1 is 2 and 2+3 is 5 so 2/5', 'fractions.add-denominators'],
    [1, '1/2 and 1/3 makes 2/5', 'fractions.add-denominators'],
    [1, 'not 5/6, it is 2/5', 'fractions.add-denominators'],
    [1, '0.4', 'fractions.add-denominators'],
    [1, 'I used sixths and got 2/6', 'fractions.unscaled-numerators'],
    [4, '1/2 + 1/4 is 2/4', 'fractions.add-numerators-only'],
    [1, '1/2 times 1/3 is 1/6', 'fractions.multiply-instead'],
  ])('problem %i: "%s" is wrong: %s', (value, text, misconception) => {
    const r = checkFraction(problemFor(value), text);
    expect([r.status, r.misconception]).toEqual(['retry', misconception]);
  });
  test.each(['3/6 and 2/6', '1/2 + 1/3', 'cut them into 6', 'is it 5/6?', 'half is 3/6 and a third is 2/6'])(
    '"%s" gives no final answer, so it is not marked right and names no misconception',
    (text) => {
      const r = checkFraction(problemFor(1), text);
      expect(r.status).not.toBe('correct');
      expect(r.misconception).toBeUndefined();
    },
  );
});

describe('other topics', () => {
  test('rejecting the halving idea is not halving', () => {
    expect(check('square', 36, 'not half, it is 6 because 6x6=36')).toBe('correct');
    expect(check('square', 36, 'half of 36')).toBe('halved');
    expect(diagnose(goal('square', 36), { variable: 0 }, 'not half, it is 6 because 6x6=36')).toBeUndefined();
  });
  test('an estimate that starts from the squares', () => {
    expect(check('estimate', 50, '49 and 64 so 7 and 8')).toBe('correct');
    expect(check('estimate', 50, 'between 49 and 64')).toBe('unclear');
  });
  test('an equation solved before it is answered', () => {
    expect(check('equation', 3, 'x + 3 = 8 so x = 5')).toBe('correct');
    expect(check('equation', 3, 'I subtracted 3 from both sides and got 5')).toBe('correct');
    expect(check('equation', 3, 'I subtracted 3 from both sides and got 6')).toBe('retry');
  });
  test('a parabola counted in words', () => {
    expect(check('parabola', 9, 'it crosses twice', 4)).toBe('correct');
    expect(check('parabola', 9, 'two because the curve crosses in two places', 4)).toBe('correct');
    expect(check('parabola', 9, 'no real roots because it never touches the axis', -4)).toBe('correct');
    expect(check('parabola', 9, 'it crosses twice', -4)).toBe('retry');
  });
  test.each([
    [1, 'spin, not orbit', 'correct'],
    [1, 'orbit, not spin', 'retry'],
    [2, 'orbit, because rotation makes a day', 'correct'],
    [2, 'Earth goes around the Sun', 'correct'],
    [3, 'it would not be shorter, it would be longer', 'correct'],
    [3, 'longer', 'correct'],
    [1, 'not sure', 'unclear'],
    [1, 'spin and orbit', 'unclear'],
  ])('Earth goal %i: "%s" is %s', (stage, text, verdict) => {
    const g = goal('earth', stage);
    expect(activity(g, initialFrame(g), { kind: 'answer', text, method: 'typed' }).verdict).toBe(verdict);
  });
});

describe('a topic opens the lesson it names', () => {
  test.each([
    ['Teach me fractions', 'fraction'],
    ['Fractions for class 6', 'fraction'],
    ['help me with fractions please', 'fraction'],
    ['equivalent fractions', ''],
    ['subtracting fractions', ''],
    ['multiply fractions', ''],
    ['Earth · what makes a day?', 'earth'],
    ['Why does the Earth spin?', 'earth'],
    ['layers of the Earth', ''],
    ['earth day', ''],
    ['How does Earth have seasons?', ''],
    ['x squared', 'parabola'],
    ['Maxwell equations', ''],
    ['differential equations', ''],
    ['linear algebra', ''],
    ['balance the equation H2 + O2', ''],
    ['x + 3 = 8', 'equation'],
    ['How do I solve x + 3 = 8?', 'equation'],
  ])('"%s" → "%s"', (topic, kind) => expect(subjectFor(topic)).toBe(kind));
  test.each(['layers of the Earth', 'Maxwell equations', 'linear algebra'])('"%s" opens no prepared sample', (topic) =>
    expect(getSample(topic)).toBeUndefined(),
  );
});
