export type Point3 = readonly [number, number, number];
export type CameraPose = {
  position: Point3;
  target: Point3;
};
export type OrbitFrame = {
  phase: number;
  camera: CameraPose;
  trail: number;
  diagram: number;
};

export const ORBIT_RADIUS = 1.6;

export function clampProgress(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

export function orbitPositionAt(phase: number, radius = ORBIT_RADIUS): Point3 {
  const progress = clampProgress(phase);
  const angle = progress === 1 ? 0 : progress * 2 * Math.PI;
  return [radius * Math.cos(angle), 0, radius * Math.sin(angle)];
}

