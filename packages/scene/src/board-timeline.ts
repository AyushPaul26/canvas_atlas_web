// Where every object on the live board is at a moment of narration. Adapted from the desktop engine's
// `evaluateVisualFrame` (timeline.ts): the board is recomputed from the validated scene each time, never accumulated,
// so pausing, replaying and reopening always show the same picture. No timers or DOM here.
import type { BoardScene, SceneAction, SceneObject, SceneProperty } from '../../protocol/src/board-scene.ts';
import { BOARD } from '../../protocol/src/board-scene.ts';

/** The spoken sentence and how far through it narration is (0 to 1). */
export type SceneClock = { cue: number; progress: number };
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
  /** Drawn with the sentence now being spoken, as opposed to earlier ones. */
  current: boolean;
};
export type SceneFrame = {
  objects: ObjectState[];
  camera: { x: number; y: number; zoom: number };
  controls: Record<string, number>;
  /** The last `set` action (by index) that moved each control, so a later change by the student can win. */
  controlActions: Record<string, number>;
  /** Some action has not fired yet, or a motion is still running: keep animating. */
  pending: boolean;
  /** Targets that are not board objects (3D shapes, orbiting bodies): shown and emphasised. */
  marks: Record<string, { visible: boolean; highlighted: boolean }>;
  /** 3D shapes moved by `move` with xyz. */
  positions: Record<string, [number, number, number]>;
  /** Where `view` put the 3D camera, if it did. */
  view?: [number, number, number];
};

const pointShapes = new Set<SceneObject['kind']>(['line', 'arrow', 'path', 'polygon']);
export const anchorOf = (o: SceneObject): [number, number] =>
  pointShapes.has(o.kind) && o.points?.length ? [o.points[0][0] + o.x, o.points[0][1] + o.y] : [o.x, o.y];

export const fired = (a: Pick<SceneAction, 'cue' | 'at'>, clock: SceneClock) =>
  a.cue < clock.cue || (a.cue === clock.cue && clock.progress + 1e-9 >= a.at);

/** Actions in the order they fire: by sentence, then position in it, then as written. */
export function actionOrder(scene: BoardScene) {
  return scene.actions
    .map((action, index) => ({ action, index }))
    .sort((p, q) => p.action.cue - q.action.cue || p.action.at - q.action.at || p.index - q.index);
}

/** Uniform speed along unequal segments (the desktop `pathPosition`). */
export function along(points: readonly (readonly [number, number])[], amount: number): [number, number] {
  if (amount <= 0) return [points[0][0], points[0][1]];
  const last = points[points.length - 1];
  if (amount >= 1) return [last[0], last[1]];
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let remaining = lengths.reduce((sum, l) => sum + l, 0) * amount;
  for (const [i, l] of lengths.entries()) {
    if (!l) continue;
    if (remaining <= l) {
      const t = remaining / l;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t];
    }
    remaining -= l;
  }
  return [last[0], last[1]];
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * The board at `clock`. `age(index)` is how long ago action `index` fired, in milliseconds (Infinity when it finished
 * long ago, as on a reopened lesson). Motions run for their `ms`, or jump when motion is reduced.
 */
export function sceneFrame(
  scene: BoardScene,
  clock: SceneClock,
  age: (index: number) => number,
  reduced = false,
): SceneFrame {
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
      visible: o.cue <= clock.cue,
      highlighted: false,
      current: o.cue === clock.cue,
    });
  }
  const order = actionOrder(scene);
  // An object whose first visibility action is a reveal starts hidden; a later path starts from its first point.
  const seen = new Set<string>(),
    moved = new Set<string>();
  for (const { action: a } of order) {
    const s = a.target ? states.get(a.target) : undefined;
    if (!s) continue;
    if ((a.do === 'show' || a.do === 'hide') && !seen.has(s.object.id)) {
      seen.add(s.object.id);
      if (a.do === 'show') s.visible = false;
    }
    if (a.do === 'path' && a.points && !moved.has(s.object.id)) {
      moved.add(s.object.id);
      [s.x, s.y] = a.points[0];
    }
  }
  const camera = { x: BOARD.width / 2, y: BOARD.height / 2, zoom: 1 };
  // 3D shapes and orbiting bodies: a reveal hides them until it fires, as for board objects.
  const marks: SceneFrame['marks'] = {};
  const solids = new Map((scene.space?.nodes ?? []).map((n) => [n.id, [...n.position] as [number, number, number]]));
  for (const id of [...solids.keys(), ...(scene.orbits?.bodies.map((b) => b.id) ?? []), ...(scene.orbits ? ['centre'] : [])])
    marks[id] = { visible: true, highlighted: false };
  const revealed = new Set<string>();
  for (const { action: a } of order)
    if (a.target && marks[a.target] && (a.do === 'show' || a.do === 'hide') && !revealed.has(a.target)) {
      revealed.add(a.target);
      if (a.do === 'show') marks[a.target].visible = false;
    }
  const positions: SceneFrame['positions'] = {};
  let view: SceneFrame['view'];
  const controls = Object.fromEntries(scene.controls.map((c) => [c.id, c.value]));
  const controlActions: Record<string, number> = {};
  let pending = false;
  for (const { action: a, index } of order) {
    if (!fired(a, clock)) {
      pending = true;
      continue;
    }
    const elapsed = age(index);
    const amount = reduced || !a.ms ? 1 : Math.max(0, Math.min(1, elapsed / a.ms));
    if (amount < 1) pending = true;
    const t = ease(amount);
    const s = a.target ? states.get(a.target) : undefined;
    const m = a.target ? marks[a.target] : undefined;
    if (m && (a.do === 'show' || a.do === 'hide')) m.visible = a.do === 'show';
    if (m && (a.do === 'highlight' || a.do === 'unhighlight')) m.highlighted = a.do === 'highlight';
    if (a.do === 'move' && a.xyz && a.target && solids.has(a.target)) {
      const from = solids.get(a.target)!;
      const at = from.map((v, k) => v + (a.xyz![k] - v) * t) as [number, number, number];
      solids.set(a.target, amount >= 1 ? [...a.xyz] : at);
      positions[a.target] = solids.get(a.target)!;
    }
    if (a.do === 'view' && a.xyz) {
      const from = view ?? scene.space?.camera.position ?? [0, 6, 14];
      view = from.map((v, k) => v + (a.xyz![k] - v) * t) as [number, number, number];
    }
    switch (a.do) {
      case 'show':
      case 'hide':
        if (s) {
          s.visible = a.do === 'show';
          // Revealed now: it draws itself on with this sentence.
          if (a.do === 'show') s.current = a.cue === clock.cue;
        }
        break;
      case 'highlight':
      case 'unhighlight':
        if (s) s.highlighted = a.do === 'highlight';
        break;
      case 'move':
        if (s && a.to) {
          s.x += (a.to[0] - s.x) * t;
          s.y += (a.to[1] - s.y) * t;
        }
        break;
      case 'path':
        if (s && a.points) [s.x, s.y] = along(a.points, t);
        break;
      case 'change':
        if (s && a.property && a.value != null) {
          const from = (s[a.property as SceneProperty] as number | undefined) ?? defaultOf(a.property);
          (s as Record<SceneProperty, number | undefined>)[a.property] = clampProperty(
            a.property,
            from + (a.value - from) * t,
          );
        }
        break;
      case 'camera': {
        const to = a.to ?? [camera.x, camera.y];
        camera.x += (to[0] - camera.x) * t;
        camera.y += (to[1] - camera.y) * t;
        if (a.zoom != null) camera.zoom += (a.zoom - camera.zoom) * t;
        break;
      }
      case 'set': {
        const control = scene.controls.find((c) => c.id === a.target);
        if (control && a.value != null) {
          const target = Math.max(control.min, Math.min(control.max, a.value));
          controls[control.id] += (target - controls[control.id]) * t;
          controlActions[control.id] = index;
        }
        break;
      }
    }
  }
  return { objects: [...states.values()], camera, controls, controlActions, pending, marks, positions, view };
}

function defaultOf(p: SceneProperty) {
  return p === 'opacity' ? 1 : p === 'rotation' ? 0 : p === 'size' ? 22 : 40;
}
function clampProperty(p: SceneProperty, v: number) {
  if (p === 'opacity') return Math.max(0, Math.min(1, v));
  if (p === 'size') return Math.max(12, Math.min(48, v));
  if (p === 'rotation') return v;
  return Math.max(1, v);
}
