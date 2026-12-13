import { clampProgress } from '../scene/orbit-model';

const REVOLUTION_MS = 12_000;

export function advanceOrbit(phase: number, elapsedMs: number): number {
  const current = clampProgress(phase);
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return current;
  return clampProgress(current + elapsedMs / REVOLUTION_MS);
}
