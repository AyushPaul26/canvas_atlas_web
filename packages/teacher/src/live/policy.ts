import type { AdaptiveAction } from '../../../protocol/src/assessment';
export function nextAction(
  c: { phase: string; attempt: number },
  a: { verdict: string; hintUsed: boolean; misconceptionIds: string[] },
  gap?: string,
): AdaptiveAction {
  if (c.phase === 'closed') return 'offer-choice';
  if (a.verdict === 'correct' && c.phase === 'transfer' && !a.hintUsed) return 'advance';
  if (a.verdict === 'correct') return 'transfer-check';
  if (c.attempt >= 2) return 'offer-choice';
  if (a.verdict === 'insufficient-evidence') return 'clarify';
  if (gap) return 'revisit-prerequisite';
  if (a.misconceptionIds.length) return 'alternative-visual';
  return a.verdict === 'partial' ? 'guided-experiment' : 'alternative-visual';
}
