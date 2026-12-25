// Small sums shared by the 3D models and the paper labs.
export type Reading = { label: string; value: string };
export const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 to 1 as x passes from a to b, easing in and out. */
export const ramp = (x: number, a: number, b: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
