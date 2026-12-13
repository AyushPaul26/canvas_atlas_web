import { clampProgress } from '../scene/orbit-model';

// Seconds in the first complete pass of the recording. These are scroll coordinates,
// not a running clock. The only free-running animation is the astronaut's float.
export const DURATION = 14.15;
export const chapters = [
  { id: 'arrival', at: 0, start: -1, end: 1.15 },
  { id: 'follow-the-orbit', at: 3.35, start: 2.52, end: 4.08 },
  { id: 'visor', at: 5.72, start: 5.13, end: 6.43 },
  { id: 'heat', at: 8.68, start: 8.18, end: 9.13 },
  { id: 'cooling', at: 9.64, start: 9.22, end: 9.97 },
  { id: 'orbit-diagram', at: 11.46, start: 10.54, end: 12.17 },
  { id: 'pack', at: DURATION, start: 12.88, end: DURATION + 1 },
] as const;

export function smooth(start: number, end: number, t: number) {
  const u = clampProgress((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}

// Monotone cubic Hermite curves keep the crane moves continuous without a lens
// overshoot at the glass. Extrema and holds have a zero tangent.
function tangent(previous: number, next: number) {
  return previous * next <= 0 ? 0 : 2 * previous * next / (previous + next);
}

export function sample(keys: readonly number[][], time: number) {
  const i = keys.findIndex(key => key[0] > time);
  if (i < 1) return keys[i === 0 ? 0 : keys.length - 1].slice(1);
  const a = keys[i - 1];
  const b = keys[i];
  const prev = keys[i - 2];
  const next = keys[i + 1];
  const span = b[0] - a[0];
  const t = (time - a[0]) / span;
  const s = 1 - t;
  return a.slice(1).map((value, column) => {
    const k = column + 1;
    const delta = (b[k] - value) / span;
    const left = prev ? tangent((value - prev[k]) / (a[0] - prev[0]), delta) : 0;
    const right = next ? tangent(delta, (next[k] - b[k]) / (next[0] - b[0])) : 0;
    return value + (b[k] - value) * t * t * (3 - 2 * t) + span * t * s * (s * left - t * right);
  });
}

// Time, subject x/y in the frame, vertical metres in view at the focus plane,
// azimuth, elevation, roll (degrees), focus height and depth relative to the waist.
const airlock = [
  [0,    .598, .602,3.62,  20,  16, -12, 0, 0],
  [.78,  .599, .577,3.56,  22,  21, -12, 0, 0],
  [1,    .60,  .54, 3.51,  24,  26, -13, 0, 0],
  [1.4,  .63,  .46, 3.36,  40,  45, -12, 0, 0],
  [1.78, .64,  .475,3.29,  58,  53,  -8, 0, 0],
  [2.30, .68,  .49, 3.27,  31,  37, -12, 0, 0],
  [2.62, .695, .44, 3.10,  19,  15, -13, 0, 0],
  [3.04, .744, .69, 2.04,  19,  -5, -13, .12, .03],
  [3.39, .75,  .605,1.97,  11,   2,  -9, .13, .03],
  [3.8,  .716, .50, 2.16,   3,  25,  -5, .03, 0],
  [4.10, .67,  .53, 2.15,  -4,  35,  -1, 0, 0],
];

const visor = [
  [4.56, .75, .60, 1.52,  9, -4, -9, .71, .15],
  [5.20, .72, .55, 1.28,  7, -4, -7, .71, .15],
  [5.85, .70, .52, 1.04,  4, -3, -4, .71, .15],
  [6.28, .585,.505,.755,  1, -1, -2, .71, .16],
  [6.68, .50, .50, .531,  0,  0,  0, .71, .17],
  [7.03, .50, .50, .335,  0,  0,  0, .71, .19],
  [7.38, .50, .50, .135,  0,  0,  0, .71, .22],
];

const inspection = [
  [5.96, .666, .492, 11.4, 119,  2, 25, 0, 0],
  [6.62, .625, .505, 7.52, 117,  2, 24, 0, 0],
  [7.38, .685, .5,   3.34, 112,  1, 27, 0, 0],
  [8.04, .70,  .52,  3.08, 109,  1, 23, 0, 0],
  [8.68, .69,  .53,  2.60,  93, -1, 13, 0, 0],
  [9.08, .68,  .50,  2.39,  78, -2,  9, 0, 0],
  [9.57, .69,  .49,  2.32,  86, -1,  7, 0, 0],
  [9.98, .68,  .50,  2.14,  87,  1, 13, 0, 0],
  [10.4, .68,  .51,  1.22,  48,  5,  2, .37, .02],
  [10.9, .70,  .51,  1.14,  51,  4,  2, .39, .02],
  [11.6, .70,  .52,  1.00,  77,  2,  1, .36, .01],
  [11.94,.69,  .53,  1.13,  81,  2,  2, .34, .01],
  [12.29,.68,  .58,  2.36,  86,  3,  9, .08, 0],
  [12.46,.68,  .58,  2.36,  86,  3,  9, .08, 0],
  [12.83,.69,  .66,  2.13, 171,  8,  3, .05, 0],
  [13.5, .69,  .68,  2.08, 183,  2,  1, .08, 0],
  [DURATION,.69,.68, 2.04, 186,  0,  0, .08, 0],
];

// Time, Earth's limb at the frame centre, bank, and ground-track coordinates.
const horizon = [
  [0, .543, -.065, .12, .1], [.78, .474, -.065, .147, .11],
  [1, .33, -.068, .18, .13], [1.45, .059, -.04, .31, .19],
  [1.78, .075, -.016, .51, .21], [2.32, .14, -.055, .82, .23],
  [2.65, .32, -.066, 1.02, .25], [3.03, .785, -.055, 1.14, .27],
  [3.35, .58, -.036, 1.18, .27], [3.84, -.27, .015, 1.29, .24],
  [4.1, -.40, .03, 1.36, .24],
  [4.11, .096, 0, 1.39, .34], [4.60, .112, 0, 1.49, .36],
  [4.61, 1.28, 0, 1.52, .35], [6.75, 1.1, 0, 1.62, .34],
  [7.52, .988, -.047, 1.71, .32], [8.1, .94, -.038, 1.75, .31],
  [9.12, .805, -.038, 1.91, .29], [9.67, .729, -.058, 2.06, .28],
  [10.1, .747, -.062, 2.21, .26], [10.49, .603, -.06, 2.4, .25],
  [11.72, .708, -.044, 2.61, .29], [12.48, .762, -.04, 2.75, .34],
  [12.83, .213, -.026, 2.98, .36], [13.22, .24, -.032, 3.21, .38],
  [DURATION, .236, -.034, 3.42, .4],
];

export type StoryFrame = ReturnType<typeof storyFrameAt>;

export function storyFrameAt(progress: number, compact: boolean) {
  const time = DURATION * clampProgress(progress);
  const shot = time < 4.1 ? 'airlock' : time < 4.61 ? 'clip' : time < 7.38 ? 'visor' : 'inspection';
  const [limb, bank, longitude, latitude] = sample(horizon, time);
  const chapter = chapters.findLast(item => time >= item.start)?.id ?? 'arrival';
  const heat = 1 - smooth(9.71, 10.04, time);
  const thermal = smooth(5.98, 6.52, time) * heat;
  const transition = smooth(6.02, 6.54, time);
  const frame = (path: number[][]) => {
    const [x, y, height, yaw, pitch, roll, focusY, focusZ] = sample(path, time);
    const close = path === visor ? smooth(5.88, 6.72, time) : 0;
    const portraitLift = .08 * (1 - smooth(.82, 1.57, time));
    const pack = smooth(12.48, 12.89, time);
    return {
      x: compact ? .53 + .12 * (x - .6) : x,
      y: compact ? .712 + (y - .53) * .32 - .20 * close - portraitLift + .063 * pack : y,
      height: compact ? height * (1.39 - .39 * close + .26 * pack) : height,
      yaw, pitch, roll, focusY, focusZ,
    };
  };
  return {
    time, chapter, shot, compact, transition, thermal,
    cooling: smooth(9.09, 9.44, time) * (1 - smooth(9.73, 9.97, time)),
    layers: smooth(10.33, 11.22, time) * (1 - smooth(11.81, 12.24, time)),
    camera: frame(shot === 'visor' ? visor : shot === 'inspection' ? inspection : airlock),
    reflection: frame(inspection),
    earth: { limb: limb + (compact ? .116 : 0), bank, longitude, latitude, sunset: smooth(12.93, 14, time) },
  };
}

