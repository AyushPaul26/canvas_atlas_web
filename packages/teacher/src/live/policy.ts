import type { AdaptiveAction } from '../../../protocol/src/assessment';
export function nextAction(
  c: { phase: string; attempt: number },
  a: { verdict: string; hintUsed: boolean; misconceptionIds: string[] },
  gap?: string,
): AdaptiveAction {
  if (c.phase === 'closed') return 'offer-choice';
  if (a.verdict === 'correct' && c.phase === 'transfer' && !a.hintUsed) return 'advance';
  if (a.verdict === 'correct') return 'transfer-check';
  // An answer that cannot be assessed yet is not a failed attempt, so it never triggers the repair limit.
  if (a.verdict === 'insufficient-evidence') return 'clarify';
  if (c.attempt >= 2) return 'offer-choice';
  if (gap) return 'revisit-prerequisite';
  if (a.misconceptionIds.length) return 'alternative-visual';
  return a.verdict === 'partial' ? 'guided-experiment' : 'alternative-visual';
}
