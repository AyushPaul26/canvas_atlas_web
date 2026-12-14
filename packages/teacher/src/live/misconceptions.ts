// The misconceptions Canvas Atlas can recognise by rule, never by a model's guess. Each id is stable: it labels the
// student's memory notes and groups the teacher's batch view.
import type { Frame, Goal } from '../../../protocol/src/live-classroom.ts';
import { checkMath } from './activities.ts';
import { checkFraction, problemFor } from './fractions.ts';

export const MISCONCEPTIONS = {
  'fractions.add-denominators': {
    topic: 'fractions',
    label: 'Adds the denominators',
    note: 'adds the bottom numbers as well as the top numbers when adding fractions, so 1/2 + 1/3 becomes 2/5',
  },
  'fractions.add-numerators-only': {
    topic: 'fractions',
    label: 'Keeps one denominator without converting',
    note: 'adds the top numbers and keeps one of the bottom numbers even when the pieces are different sizes',
  },
  'fractions.unscaled-numerators': {
    topic: 'fractions',
    label: 'Finds a common denominator but leaves the tops unchanged',
    note: 'finds a common denominator but does not change the top numbers to match, so 1/2 + 1/3 becomes 2/6',
  },
  'fractions.multiply-instead': {
    topic: 'fractions',
    label: 'Multiplies instead of adding',
    note: 'multiplies the fractions when asked to add them',
  },
  'square-roots.halving': {
    topic: 'square roots',
    label: 'Halves the area instead of finding equal sides',
    note: 'divides the area by two when looking for the side of a square',
  },
} as const;
export type MisconceptionId = keyof typeof MISCONCEPTIONS;
export const isMisconception = (id: string): id is MisconceptionId => Object.hasOwn(MISCONCEPTIONS, id);

/** The topic a goal practises, for memory labels and briefings. */
export function topicOf(goal: Pick<Goal, 'kind'>) {
  return goal.kind === 'fraction'
    ? 'fractions'
    : ['square', 'garden', 'estimate'].includes(goal.kind)
      ? 'square roots'
      : goal.kind === 'equation'
        ? 'equations'
        : goal.kind === 'parabola'
          ? 'quadratics'
          : goal.kind === 'earth'
            ? 'days and years'
            : 'open';
}

/** The known misconception behind an answer, if the rules recognise one. */
export function diagnose(goal: Goal, frame: Pick<Frame, 'variable'>, answer: string): MisconceptionId | undefined {
  if (goal.kind === 'fraction') return checkFraction(problemFor(goal.value), answer).misconception;
  if ((goal.kind === 'square' || goal.kind === 'garden') && checkMath(goal, frame, answer) === 'halved')
    return 'square-roots.halving';
  return undefined;
}
