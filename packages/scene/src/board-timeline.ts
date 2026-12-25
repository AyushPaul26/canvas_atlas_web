// Performing a directed scene. The conductor follows the narration and records when each beat of the plan fired, on
// one scene clock; the frame is then a pure function of that record, so the board is never accumulated:
//
// - Pause stops the clock: the picture holds, mid-stroke if need be.
// - Resume carries on from there.
// - Replay un-fires what comes after the new position, and those beats perform again.
// - Reopening a lesson settles everything already said: the same final board, with nothing animating.
//
// Adapted from the desktop engine's `evaluateVisualFrame` (timeline.ts). No timers or DOM here.
import type { BoardScene, SceneObject, SceneProperty } from '../../protocol/src/board-scene.ts';
import { BOARD, boundProperties, stageTargets } from '../../protocol/src/board-scene.ts';
import { evaluate, PLACEHOLDER, readExpression, shown } from '../../protocol/src/expression.ts';
import type { MathExpression } from '../../protocol/src/math-model.ts';
import { anchorOf, directScene, entrance, type Beat, type Direction, type Ease, type EnterStyle } from './board-director.ts';

export { anchorOf } from './board-director.ts';

export type ObjectState = {
  object: SceneObject;
  /** The anchor: the centre of round shapes, text and equations, the top-left of a rect, the first point otherwise. */
  x: number;
  y: number;
  w?: number;
  h?: number;
  r?: number;
  rotation: number;
  opacity: number;
  size?: number;
  visible: boolean;
  highlighted: boolean;
  /** 0 to 1 as the object arrives (drawn on, popped, written or faded in). */
  enter: number;
  style: EnterStyle;
  /** 1, falling to 0 while the object leaves. */
  presence: number;
  /** 1 while the ink is fresh, drying to 0. */
  wet: number;
  /** A ripple of attention, 0 to 1, while one is running. */
  pulse?: number;
  /** 1 normally; lower while the spotlight is on something else. */
  light: number;
  /** The words of a text or equation, with its `{expression}` parts worked out. */
  text?: string;
};
export type Trail = { key: string; tone: SceneObject['tone']; points: [number, number][] };
export type SceneFrame = {
  objects: ObjectState[];
  /** Where moving objects have been. */
  trails: Trail[];
  camera: { x: number; y: number; zoom: number };
  controls: Record<string, number>;
  /** When (in firing order) the tutor last moved each control, so a later change by the student can win. */
  controlSeq: Record<string, number>;
  /** Controls the tutor is moving right now. */
  driven: string[];
  /** Something is still in motion: draw another frame. */
  animating: boolean;
  /** Targets that are not board objects (3D shapes, bodies, a model's parts, places, events): shown and emphasised. */
  marks: Record<string, { visible: boolean; highlighted: boolean }>;
  /** 3D shapes moved by `move` with xyz. */
  positions: Record<string, [number, number, number]>;
  /** Where `view` put the 3D camera, if it did. */
  view?: [number, number, number];
};

/** Uniform speed along unequal segments (the desktop `pathPosition`). */
export function along(points: readonly (readonly [number, number])[], amount: number): [number, number] {
  return portion(points, amount).at(-1)!;
}
/** The part of a polyline covered at `amount` (0 to 1) of its length. */
export function portion(points: readonly (readonly [number, number])[], amount: number): [number, number][] {
  const first: [number, number] = [points[0][0], points[0][1]];
  if (amount <= 0) return [first];
  const all = points.map((p) => [p[0], p[1]] as [number, number]);
  if (amount >= 1) return all;
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let remaining = lengths.reduce((sum, l) => sum + l, 0) * amount;
  const out = [first];
  for (const [i, l] of lengths.entries()) {
    if (l && remaining <= l) {
      const t = remaining / l;
      out.push([points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t]);
      return out;
    }
    remaining -= l;
    out.push(all[i + 1]);
  }
  return out;
}

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
/** Motion curves: smooth eases in and out, spring overshoots a little and settles, steady is constant speed. */
export function eased(kind: Ease, t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (kind === 'steady') return t;
  if (kind === 'spring') {
    const c = 1.70158 * 1.15;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
  }
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/**
 * What the narrator is doing, as the board sees it. `progress` is left out when the voice reports no position; the
 * sentence is then timed by `cueMs` when given (captions), or by the director's estimate.
 */
export type Following = { cue: number; progress?: number; playing: boolean; paused: boolean; cueMs?: number };

/** Follows the narration through a directed scene and records when each beat fired. */
export class Conductor {
  /** The scene clock, in milliseconds. It runs while the lesson is not paused. */
  time = 0;
  private readonly at: number[];
  private readonly order: number[];
  private counter = 0;
  private cueStart: (number | undefined)[] = [];
  private last?: { cue: number; progress: number; playing: boolean };
  readonly direction: Direction;
  constructor(direction: Direction) {
    this.direction = direction;
    this.at = direction.beats.map(() => NaN);
    this.order = direction.beats.map(() => 0);
  }
  /** A place in the order of events, for something the student did (a slider moved). */
  stamp() {
    return ++this.counter;
  }
  private fire(beat: Beat, when: number) {
    this.at[beat.key] = when;
    this.order[beat.key] = ++this.counter;
  }
  /** Moves the clock on by `dt` milliseconds and fires what the narration has reached. */
  update(dt: number, n: Following) {
    if (n.paused) {
      // Paused: the clock stands still and nothing fires. A board first seen while paused (a lesson reopened where
      // it was left) shows what had been said, settled.
      if (!this.last) this.update(0, { cue: n.cue, playing: false, paused: false });
      return;
    }
    this.time += clamp(Number.isFinite(dt) ? dt : 0, 0, 250);
    const { beats, estimates } = this.direction;
    const first = !this.last;
    const length = n.cueMs ?? estimates[n.cue] ?? 2000;
    let progress = 1;
    if (n.playing) {
      if (this.cueStart[n.cue] === undefined || (this.last && n.cue !== this.last.cue))
        this.cueStart[n.cue] = this.time - (n.progress ?? 0) * length;
      progress = clamp(n.progress ?? (this.time - this.cueStart[n.cue]!) / length);
    }
    const before = (b: Beat, cue: number, p: number) => b.cue < cue || (b.cue === cue && b.at <= p + 1e-9);
    if (this.last && n.playing) {
      const back = n.cue < this.last.cue || (n.cue === this.last.cue && progress < this.last.progress - 0.12);
      if (back) {
        // Replay: what comes after the new position has not happened yet, and performs again when reached.
        for (const b of beats) if (!before(b, n.cue, progress)) this.at[b.key] = NaN;
        this.cueStart = this.cueStart.map((v, cue) => (cue > n.cue ? undefined : v));
        this.cueStart[n.cue] = this.time - progress * length;
      } else if (n.cue === this.last.cue) progress = Math.max(progress, this.last.progress);
    }
    for (const b of beats) {
      if (!Number.isNaN(this.at[b.key]) || !before(b, n.cue, progress)) continue;
      // On opening a board, what was said in earlier sentences (or the whole lesson so far, when nothing is being
      // spoken) has already happened. Only what the narration reaches from here on is performed.
      const settled = first && (!n.playing || b.cue < n.cue);
      this.fire(b, settled ? -Infinity : this.time);
    }
    this.last = { cue: n.cue, progress, playing: n.playing };
  }
  /** Where the narration is, as last seen. */
  get position() {
    return this.last;
  }
  frame(reduced = false): SceneFrame {
    return performFrame(this.direction, this.time, this.at, this.order, reduced);
  }
}

/** The finished board after sentence `cue`, with nothing in motion: a reopened lesson, notes, a test. */
export function settledFrame(scene: BoardScene, sentences: readonly string[], cue: number, reduced = false) {
  const conductor = new Conductor(directScene(scene, sentences));
  conductor.update(0, { cue, playing: false, paused: false });
  return conductor.frame(reduced);
}

function performFrame(direction: Direction, time: number, at: number[], order: number[], reduced: boolean): SceneFrame {
  const { scene, beats } = direction;
  const states = new Map<string, ObjectState>();
  for (const o of scene.objects) {
    const [x, y] = anchorOf(o);
    states.set(o.id, {
      object: o,
      x,
      y,
      w: o.w ?? undefined,
      h: o.h ?? undefined,
      r: o.r ?? (o.kind === 'dot' ? 7 : undefined),
      rotation: o.rotation ?? 0,
      opacity: o.opacity ?? 1,
      size: o.size ?? undefined,
      visible: false,
      highlighted: false,
      enter: 0,
      style: entrance(o).style,
      presence: 1,
      wet: 0,
      light: 1,
    });
  }
  // A body that will follow a path waits at the path's first point.
  const placed = new Set<string>();
  for (const b of beats)
    if (b.kind === 'action' && b.action.do === 'path' && b.action.points && b.action.target) {
      const s = states.get(b.action.target);
      if (s && !placed.has(b.action.target)) [s.x, s.y] = b.action.points[0];
      placed.add(b.action.target);
    }
  const camera = { x: BOARD.width / 2, y: BOARD.height / 2, zoom: 1 };
  const marks: SceneFrame['marks'] = {};
  const solids = new Map((scene.space?.nodes ?? []).map((n) => [n.id, [...n.position] as [number, number, number]]));
  for (const { id } of stageTargets(scene)) marks[id] = { visible: true, highlighted: false };
  // A 3D shape or body whose first show-or-hide action is a show waits hidden for it.
  const revealed = new Set<string>();
  for (const b of beats)
    if (b.kind === 'action' && b.action.target && marks[b.action.target] && ['show', 'hide'].includes(b.action.do)) {
      if (!revealed.has(b.action.target) && b.action.do === 'show') marks[b.action.target].visible = false;
      revealed.add(b.action.target);
    }
  const positions: SceneFrame['positions'] = {};
  let view: SceneFrame['view'];
  const controls = Object.fromEntries(scene.controls.map((c) => [c.id, c.value]));
  const controlSeq: Record<string, number> = {};
  const driven: string[] = [];
  const trails: Trail[] = [];
  // The spotlight: for a moment after a highlight or pulse, everything else steps back.
  let spot = 0;
  const lit = new Set<string>();
  let animating = direction.ambient && !reduced;

  const done = beats.filter((b) => !Number.isNaN(at[b.key])).sort((p, q) => order[p.key] - order[q.key]);
  for (const b of done) {
    const age = time - at[b.key];
    const amount = reduced || !b.ms ? 1 : clamp(age / b.ms);
    if (amount < 1) animating = true;
    const k = eased(b.ease, amount);
    const arrive = (s: ObjectState, style: EnterStyle) => {
      s.visible = true;
      s.presence = 1;
      s.style = style;
      s.enter = amount;
      const dry = reduced ? 1 : clamp((age - b.ms) / 1400);
      s.wet = 1 - dry;
      if (dry < 1) animating = true;
    };
    if (b.kind === 'lean') {
      if (reduced) continue;
      camera.x += (b.to[0] - camera.x) * k;
      camera.y += (b.to[1] - camera.y) * k;
      camera.zoom += (b.zoom - camera.zoom) * k;
      continue;
    }
    if (b.kind === 'enter') {
      const s = states.get(b.id);
      if (!s) continue;
      if (b.from) {
        // Carried over from the previous board: already drawn, gliding to its new place.
        s.visible = true;
        s.enter = 1;
        const glide = (from: number | undefined, to: number | undefined) =>
          from === undefined || to === undefined ? to : from + (to - from) * k;
        s.x = glide(b.from.x, s.x)!;
        s.y = glide(b.from.y, s.y)!;
        s.w = glide(b.from.w, s.w);
        s.h = glide(b.from.h, s.h);
        s.r = glide(b.from.r, s.r);
        s.rotation = glide(b.from.rotation, s.rotation)!;
      } else arrive(s, b.style);
      continue;
    }
    const a = b.action;
    const s = a.target ? states.get(a.target) : undefined;
    const m = a.target ? marks[a.target] : undefined;
    const focus = (hold: number) => {
      if (reduced || !a.target) return;
      const ripple = age / 900;
      if (s && ripple < 1) {
        s.pulse = ripple;
        animating = true;
      }
      const envelope = Math.min(clamp(age / 220), 1 - clamp((age - hold) / 800));
      if (envelope > 0) {
        spot = Math.max(spot, envelope);
        lit.add(a.target);
        animating = true;
      }
    };
    switch (a.do) {
      case 'show':
        if (m) m.visible = true;
        if (s) arrive(s, entrance(s.object).style);
        break;
      case 'hide':
        if (m) m.visible = false;
        if (s) {
          const leaving = reduced ? 1 : clamp(age / 360);
          s.presence = 1 - leaving;
          s.visible = leaving < 1;
          if (leaving < 1) animating = true;
        }
        break;
      case 'highlight':
        if (m) m.highlighted = true;
        if (s) s.highlighted = true;
        focus(1700);
        break;
      case 'unhighlight':
        if (m) m.highlighted = false;
        if (s) s.highlighted = false;
        break;
      case 'pulse':
        focus(700);
        break;
      case 'move':
        if (a.xyz && a.target && solids.has(a.target)) {
          const from = solids.get(a.target)!;
          const now = amount >= 1 ? ([...a.xyz] as [number, number, number]) : (from.map((v, i) => v + (a.xyz![i] - v) * k) as [number, number, number]);
          solids.set(a.target, now);
          positions[a.target] = now;
        } else if (s && a.to) {
          const from: [number, number] = [s.x, s.y];
          s.x += (a.to[0] - s.x) * k;
          s.y += (a.to[1] - s.y) * k;
          if (a.trail && s.visible) trails.push({ key: 'trail-' + b.index, tone: s.object.tone, points: [from, [s.x, s.y]] });
        }
        break;
      case 'path':
        if (s && a.points) {
          const travelled = portion(a.points, k);
          [s.x, s.y] = travelled.at(-1)!;
          if (a.trail && s.visible && travelled.length > 1)
            trails.push({ key: 'trail-' + b.index, tone: s.object.tone, points: travelled });
        }
        break;
      case 'change':
        if (s && a.property && a.value != null) {
          const from = (s[a.property as SceneProperty] as number | undefined) ?? defaultOf(a.property);
          (s as Record<SceneProperty, number | undefined>)[a.property] = clampProperty(a.property, from + (a.value - from) * k);
        }
        break;
      case 'camera': {
        const to = a.to ?? [camera.x, camera.y];
        camera.x += (to[0] - camera.x) * k;
        camera.y += (to[1] - camera.y) * k;
        if (a.zoom != null) camera.zoom += (a.zoom - camera.zoom) * k;
        break;
      }
      case 'view':
        if (a.xyz) {
          const from = view ?? scene.space?.camera.position ?? [0, 6, 14];
          view = from.map((v, i) => v + (a.xyz![i] - v) * k) as [number, number, number];
        }
        break;
      case 'set': {
        const control = scene.controls.find((c) => c.id === a.target);
        if (control && a.value != null) {
          const target = clamp(a.value, control.min, control.max);
          controls[control.id] += (target - controls[control.id]) * clamp(k);
          controlSeq[control.id] = order[b.key];
          if (amount < 1) driven.push(control.id);
        }
        break;
      }
    }
  }
  if (spot > 0)
    for (const s of states.values()) if (!lit.has(s.object.id) && !s.highlighted) s.light = 1 - 0.5 * spot;
  return { objects: [...states.values()], trails, camera, controls, controlSeq, driven, animating, marks, positions, view };
}

function defaultOf(p: SceneProperty) {
  return p === 'opacity' ? 1 : p === 'rotation' ? 0 : p === 'size' ? 22 : 40;
}
function clampProperty(p: SceneProperty | (typeof boundProperties)[number], v: number) {
  if (p === 'opacity') return clamp(v);
  if (p === 'size') return clamp(v, 12, 48);
  if (p === 'rotation') return v;
  if (p === 'x') return clamp(v, -200, 1100);
  if (p === 'y') return clamp(v, -200, 650);
  return clamp(v, 1, p === 'h' ? 450 : p === 'r' ? 225 : 900);
}

type Reading = {
  bind: [(typeof boundProperties)[number], MathExpression][];
  /** The text split into plain parts and expressions. */
  text?: (string | MathExpression)[];
};
const readings = new WeakMap<BoardScene, Map<string, Reading>>();
function readingsOf(scene: BoardScene) {
  let made = readings.get(scene);
  if (made) return made;
  made = new Map();
  const names = new Set(scene.controls.map((c) => c.id));
  for (const o of scene.objects) {
    const reading: Reading = { bind: [] };
    try {
      for (const p of boundProperties) if (o.bind?.[p] != null) reading.bind.push([p, readExpression(o.bind[p]!, names, true)]);
      if (o.text && o.text.match(PLACEHOLDER)) {
        reading.text = [];
        let from = 0;
        for (const m of o.text.matchAll(PLACEHOLDER)) {
          reading.text.push(o.text.slice(from, m.index), readExpression(m[1], names, true));
          from = m.index + m[0].length;
        }
        reading.text.push(o.text.slice(from));
      }
    } catch {
      // A validated scene never gets here; an object that cannot be read stays as it was written.
      continue;
    }
    if (reading.bind.length || reading.text) made.set(o.id, reading);
  }
  readings.set(scene, made);
  return made;
}
/**
 * Lets objects follow the sliders: bound properties and the `{expression}` parts of text are worked out from the
 * current control values (the student's and the tutor's) and the scene clock. A value that is undefined (a division
 * by zero) leaves the property as it was.
 */
export function applyBindings(scene: BoardScene, frame: SceneFrame, values: Readonly<Record<string, number>>, seconds: number) {
  const all = readingsOf(scene);
  if (!all.size) return frame;
  return {
    ...frame,
    objects: frame.objects.map((s) => {
      const reading = all.get(s.object.id);
      if (!reading) return s;
      const next = { ...s };
      for (const [property, expression] of reading.bind) {
        const v = evaluate(expression, values, 0, seconds);
        if (!Number.isFinite(v)) continue;
        // A point shape's x and y shift the whole shape from where it was written.
        const base = property === 'x' ? anchorOf(s.object)[0] - s.object.x : property === 'y' ? anchorOf(s.object)[1] - s.object.y : 0;
        next[property] = clampProperty(property, v) + base;
      }
      if (reading.text)
        next.text = reading.text.map((part) => (typeof part === 'string' ? part : shown(evaluate(part, values, 0, seconds)))).join('');
      return next;
    }),
  };
}
