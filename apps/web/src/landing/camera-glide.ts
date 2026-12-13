import { clampProgress } from '../scene/orbit-model';

export type CameraGlide = { progress: number; velocity: number };

const RESPONSE = 18;

export function glideCamera(current: CameraGlide, target: number, seconds: number): CameraGlide {
  if (!Number.isFinite(seconds) || seconds <= 0) return current;

  const distance = current.progress - target;
  const carry = current.velocity + RESPONSE * distance;
  const decay = Math.exp(-RESPONSE * seconds);
  const remaining = (distance + carry * seconds) * decay;
  const velocity = (current.velocity - RESPONSE * carry * seconds) * decay;

  if (distance * remaining <= 0 || (Math.abs(remaining) < 0.00025 && Math.abs(velocity) < 0.005)) {
    return { progress: target, velocity: 0 };
  }
  return { progress: clampProgress(target + remaining), velocity };
}
