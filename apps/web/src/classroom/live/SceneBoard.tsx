// The scene board: the tutor's objects in the hand-drawn style, performed in time with its voice.
//
// The director (packages/scene/src/board-director.ts) plans the scene: when each object enters, when each action
// fires, with what motion. The conductor (board-timeline.ts) follows the narration through that plan on one scene
// clock, and the picture is computed from its record each frame. Everything here is drawn from that frame, with no
// CSS timers of its own, so pause holds the picture mid-stroke, replay performs it again, and a reopened lesson shows
// the finished board.
//
// The look: ink that draws itself and glows while wet, dots that pop, words that write on, a ripple and a brief
// spotlight when the tutor points at something, dotted trails behind moving bodies, strokes that flow, and objects
// that glide to their new place between turns instead of being redrawn. Every object is a button: clicking it asks
// about it. Reduced motion shows each state without the movement.
import { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import type { BoardScene, SceneObject } from '../../../../../packages/protocol/src/board-scene';
import { BOARD, hasStage } from '../../../../../packages/protocol/src/board-scene';
import { directScene, type Pose } from '../../../../../packages/scene/src/board-director';
import {
  anchorOf,
  applyBindings,
  Conductor,
  eased,
  type Following,
  type ObjectState,
  type SceneFrame,
} from '../../../../../packages/scene/src/board-timeline';
import { seedOf } from './Sketch';
import { MathText } from './MathText';
import { pressable } from './press';
import { flag } from '../flags';
import { Experiment } from './Experiment';
import { clearExperiment, reportExperiment } from './experiment-state';

/**
 * What the narrator reports: the sentence it is speaking and its position in the audio. `started` is set once the
 * sentence is actually being spoken (its audio may still be loading before). `estimateMs` is the sentence's length
 * when there is no audio to measure (captions only).
 */
export type Narration = {
  cue: number;
  seconds: number;
  duration: number;
  aside: boolean;
  started?: boolean;
  estimateMs?: number;
};
type Props = {
  scene: BoardScene;
  /** The sentences of this reply: the director times entrances to the words that name things. */
  sentences: string[];
  /** The sentence on the board now. */
  cue: number;
  /** Whether this scene belongs to a Quick Ask answer rather than the lesson. */
  aside: boolean;
  narration?: () => Narration | undefined;
  playing: boolean;
  paused: boolean;
  select: (label: string) => void;
  /** Shows slider values short (the reel). */
  short?: boolean;
  /** Slider values the student set earlier on this board (kept in the lesson), and where to keep new ones. */
  stored?: Record<string, number>;
  store?: (values: Record<string, number>) => void;
};

const generator = rough.generator();
const OUTLINE = 3.2,
  HATCH = 1.15;
/** One rough path: an outline or hatching line drawn with a stroke, an arrowhead, or a solid fill (dots). */
type Path = { d: string; stroke: string; width: number; fill: boolean; solid?: string; head?: boolean };
const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));

function toPaths(drawable: ReturnType<typeof generator.line>, head = false): Path[] {
  return generator.toPaths(drawable).map((p) => ({
    d: p.d,
    stroke: p.stroke,
    width: p.strokeWidth,
    fill: Math.abs(p.strokeWidth - HATCH) < 0.01,
    solid: p.stroke === 'none' && p.fill && p.fill !== 'none' ? p.fill : undefined,
    head,
  }));
}

/** Rough paths for an object at the origin of its own group (point shapes keep board coordinates). */
function shape(o: SceneObject, w?: number, h?: number, r?: number): Path[] {
  const color = 'var(--' + o.tone + ')';
  const roughness = flag('handDrawn') ? 1.1 : 0;
  const base = { seed: seedOf(o.id), roughness, bowing: roughness ? 0.9 : 0, stroke: color, strokeWidth: OUTLINE };
  const filled = o.fill
    ? { ...base, fill: color, fillStyle: 'hachure', hachureGap: 11, fillWeight: HATCH, hachureAngle: -41 }
    : base;
  const pts = (o.points ?? []).map(([x, y]) => [x + o.x, y + o.y] as [number, number]);
  switch (o.kind) {
    case 'line':
      return toPaths(generator.line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], base));
    case 'arrow': {
      const [[x, y], [x2, y2]] = pts,
        angle = Math.atan2(y2 - y, x2 - x),
        size = 17,
        spread = 0.45;
      return [
        ...toPaths(generator.line(x, y, x2, y2, base)),
        ...toPaths(
          generator.linearPath(
            [
              [x2 - size * Math.cos(angle - spread), y2 - size * Math.sin(angle - spread)],
              [x2, y2],
              [x2 - size * Math.cos(angle + spread), y2 - size * Math.sin(angle + spread)],
            ],
            { ...base, seed: base.seed + 1 },
          ),
          true,
        ),
      ];
    }
    case 'path':
      return toPaths(generator.curve(pts, base));
    case 'polygon':
      return toPaths(generator.polygon(pts, filled));
    case 'rect':
      return toPaths(generator.rectangle(0, 0, w ?? 40, h ?? 40, filled));
    case 'ellipse':
      return toPaths(generator.ellipse(0, 0, w ?? 40, h ?? 40, filled));
    case 'circle':
      return toPaths(generator.circle(0, 0, (r ?? 20) * 2, filled));
    case 'dot':
      return toPaths(
        generator.circle(0, 0, (r ?? 7) * 2, { ...base, fill: color, fillStyle: 'solid', roughness: roughness / 2 }),
      );
    default:
      return [];
  }
}

/**
 * The strokes of a shape at `enter` (0 to 1): outlines draw one after another, then the hatching sweeps in. A drawn
 * line that flows keeps its dashes moving from its first point to its last.
 */
function Strokes({ list, enter, flow }: { list: Path[]; enter: number; flow: boolean }) {
  const outlines = list.filter((p) => !p.fill && !p.solid).length;
  const hatched = list.some((p) => p.fill);
  const lead = clamp(enter / (hatched ? 0.72 : 1));
  let n = 0;
  return list.map((p, i) => {
    if (p.solid) return <path key={i} d={p.d} fill={p.solid} stroke="none" opacity={enter} />;
    if (p.fill) {
      const sweep = clamp((enter - 0.55) / 0.45);
      return sweep <= 0 ? null : (
        <path
          key={i}
          d={p.d}
          stroke={p.stroke}
          strokeWidth={p.width}
          fill="none"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - sweep}
          strokeLinecap="round"
          opacity={0.5}
        />
      );
    }
    const drawn = clamp(lead * outlines - n++);
    if (drawn <= 0) return null;
    const done = drawn >= 1;
    return (
      <path
        key={i}
        d={p.d}
        stroke={p.stroke}
        strokeWidth={p.width}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        {...(done
          ? flow && !p.head
            ? { className: 'scene-flow' }
            : {}
          : { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - drawn })}
      />
    );
  });
}

/** The middle of an object and its rough half-size, in its own group's coordinates, for the ripple of attention. */
function reach(o: SceneObject, s: ObjectState, size: number, text: string): [number, number, number] {
  if (o.kind === 'rect') return [(s.w ?? 0) / 2, (s.h ?? 0) / 2, Math.max(s.w ?? 0, s.h ?? 0) * 0.6];
  if (o.kind === 'ellipse') return [0, 0, Math.max(s.w ?? 0, s.h ?? 0) / 2];
  if (o.kind === 'circle' || o.kind === 'dot') return [0, 0, s.r ?? 8];
  if (o.kind === 'text' || o.kind === 'equation') return [0, 0, Math.min(200, text.length * size * 0.3 + 10)];
  const pts = (o.points ?? []).map(([x, y]) => [x + o.x, y + o.y]);
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs),
    h = Math.max(...ys) - Math.min(...ys);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, Math.max(w, h) / 2];
}

/**
 * What can be clicked: the whole area of a filled shape, and a generous band along the outline of a hollow one or a
 * line (so something drawn inside a hollow shape can still be picked). Thin hand-drawn strokes alone are too small a
 * target for a finger or a pointer.
 */
function Hit({ o, s, size, text }: { o: SceneObject; s: ObjectState; size: number; text: string }) {
  const area = o.fill ? { fill: 'transparent' } : { fill: 'none', stroke: 'transparent', strokeWidth: 18, pointerEvents: 'stroke' as const };
  const pts = (o.points ?? []).map(([x, y]) => x + o.x + ',' + (y + o.y)).join(' ');
  switch (o.kind) {
    case 'rect':
      return <rect width={s.w ?? 40} height={s.h ?? 40} {...area} />;
    case 'ellipse':
      return <ellipse rx={(s.w ?? 40) / 2} ry={(s.h ?? 40) / 2} {...area} />;
    case 'circle':
      return <circle r={s.r ?? 20} {...area} />;
    case 'dot':
      return <circle r={Math.max(12, s.r ?? 7)} fill="transparent" />;
    case 'polygon':
      return <polygon points={pts} {...area} />;
    case 'line':
    case 'arrow':
    case 'path':
      return <polyline points={pts} fill="none" stroke="transparent" strokeWidth={18} pointerEvents="stroke" strokeLinecap="round" />;
    case 'text': {
      const half = Math.min(440, text.length * size * 0.3 + 8);
      return <rect x={-half} y={-size * 0.8} width={half * 2} height={size * 1.6} fill="transparent" />;
    }
    default:
      return null;
  }
}

/** One object, drawn at its state for this moment. Its paths are made once per size, so moving costs nothing. */
function SceneItem({ s, select }: { s: ObjectState; select: (label: string) => void }) {
  const o = s.object;
  const round = (v?: number) => (v === undefined ? undefined : Math.round(v * 2) / 2);
  const w = round(s.w),
    h = round(s.h),
    r = round(s.r);
  const paths = useMemo(() => shape(o, w, h, r), [o, w, h, r]);
  const [ax, ay] = anchorOf(o);
  const point = o.kind === 'line' || o.kind === 'arrow' || o.kind === 'path' || o.kind === 'polygon';
  // Point shapes are drawn where they were written and shifted by the motion; the rest sit at their anchor.
  const dx = point ? s.x - ax : s.x,
    dy = point ? s.y - ay : s.y;
  const size = s.size ?? (o.kind === 'equation' ? 26 : 22);
  const text = s.text ?? o.text ?? o.label;
  const [cx, cy, half] = reach(o, s, size, text);
  const pop = s.style === 'pop' ? eased('spring', s.enter) : 1;
  const transform =
    'translate(' +
    dx +
    ' ' +
    dy +
    ')' +
    (s.rotation ? ' rotate(' + s.rotation + ' ' + cx + ' ' + cy + ')' : '') +
    (pop !== 1 ? ' scale(' + Math.max(0.001, pop) + ')' : '');
  const tone = 'var(--' + o.tone + ')';
  // Fresh ink glows, then dries.
  const glow = s.wet > 0.03 ? 'drop-shadow(0 0 ' + (2 + 5 * s.wet).toFixed(1) + 'px color-mix(in srgb, ' + tone + ' ' + Math.round(70 * s.wet) + '%, transparent))' : undefined;
  return (
    <g
      data-object={o.id}
      data-enter={s.enter >= 1 ? 'done' : 'entering'}
      className={'scene-item' + (s.highlighted ? ' lit' : '')}
      transform={transform}
      opacity={s.opacity * s.presence * s.light}
      style={glow ? { filter: glow } : undefined}
      {...pressable(o.label, () => select(o.label))}
    >
      <title>{o.label}</title>
      <Hit o={o} s={s} size={size} text={text} />
      {o.kind === 'text' ? (
        <text
          x={0}
          y={size / 3}
          textAnchor="middle"
          className="scene-label"
          // Written on from left to right.
          style={{
            fontSize: size,
            fill: tone,
            clipPath: s.enter < 1 ? 'inset(-40% ' + ((1 - s.enter) * 104 - 2).toFixed(1) + '% -40% -2%)' : undefined,
          }}
        >
          {text}
        </text>
      ) : o.kind === 'equation' ? (
        <foreignObject
          x={-Math.min(440, text.length * size * 0.36 + 30)}
          y={-size + (1 - eased('smooth', s.enter)) * 10}
          width={Math.min(880, text.length * size * 0.72 + 60)}
          height={size * 2.2}
          className="scene-equation"
          opacity={s.enter}
        >
          <div style={{ fontSize: size, color: tone }}>
            <MathText text={text} />
          </div>
        </foreignObject>
      ) : (
        <Strokes list={paths} enter={s.enter} flow={!!o.flow} />
      )}
      {s.pulse !== undefined && (
        <circle
          className="scene-ripple"
          cx={cx}
          cy={cy}
          r={half + 6 + 30 * eased('smooth', s.pulse)}
          opacity={(1 - s.pulse) * 0.9}
        />
      )}
    </g>
  );
}

/** The area the scene's objects cover (at their written positions and along their paths), with a margin. */
function extent(scene: BoardScene) {
  const xs: number[] = [],
    ys: number[] = [];
  for (const o of scene.objects) {
    const half = o.kind === 'text' || o.kind === 'equation' ? (o.text ?? o.label).length * (o.size ?? 24) * 0.32 : 0;
    const r = o.r ?? (o.kind === 'dot' ? 7 : 0),
      w = o.w ?? 0,
      h = o.h ?? 0;
    const [x0, y0] = o.kind === 'rect' ? [o.x + w / 2, o.y + h / 2] : [o.x, o.y];
    xs.push(x0 - r - half - w / 2, x0 + r + half + w / 2);
    ys.push(y0 - r - h / 2 - (half ? (o.size ?? 24) : 0), y0 + r + h / 2 + (half ? (o.size ?? 24) * 0.6 : 0));
    for (const [px, py] of o.points ?? []) {
      xs.push(px + o.x);
      ys.push(py + o.y);
    }
  }
  for (const a of scene.actions)
    for (const [px, py] of a.points ?? (a.to ? [a.to] : [])) {
      xs.push(px);
      ys.push(py);
    }
  if (!xs.length) return undefined;
  const left = Math.min(...xs) - 30,
    top = Math.min(...ys) - 24,
    w = Math.max(320, Math.max(...xs) + 30 - left),
    h = Math.max(70, Math.max(...ys) + 24 - top);
  return [left, top, w, h].map((v) => +v.toFixed(1)).join(' ');
}

/** Where everything on a board stands, for the next board to carry over what stays. */
function posesOf(frame?: SceneFrame) {
  const poses = new Map<string, Pose>();
  for (const s of frame?.objects ?? [])
    if (s.visible && s.enter >= 1)
      poses.set(s.object.id, { kind: s.object.kind, x: s.x, y: s.y, w: s.w, h: s.h, r: s.r, rotation: s.rotation });
  return poses;
}

export function SceneBoard({ scene, sentences, cue, aside, narration, playing, paused, select, short, stored, store }: Props) {
  const reduced = useMemo(reducedMotion, []);
  // What stood on the previous board, taken once when the scene changes, so objects that stay glide instead of redrawing.
  const shownFrame = useRef<SceneFrame | undefined>(undefined);
  const carried = useRef<{ scene: BoardScene; poses?: Map<string, Pose> } | undefined>(undefined);
  if (carried.current?.scene !== scene)
    carried.current = { scene, poses: carried.current ? posesOf(shownFrame.current) : undefined };
  const conductor = useMemo(
    () => new Conductor(directScene(scene, sentences, carried.current?.poses)),
    // The sentences belong to the scene's reply: a new scene is a new plan.
    [scene],
  );

  /** What the narrator is doing, for this board. */
  function following(): Following {
    const n = narration?.();
    // Another board is being spoken (a Quick Ask over the lesson, or the lesson under one): this one holds still.
    const live = playing && (!n || n.aside === aside);
    if (!live) return { cue, playing: false, paused };
    const seen = conductor.position;
    const held = seen && seen.cue === cue ? seen.progress : 0;
    if (!n) return { cue, playing: true, paused };
    // The narrator is between sentences, or this one's audio is still loading: hold where the board is.
    if (n.cue !== cue || !n.started) return { cue, progress: held, playing: true, paused };
    if (n.estimateMs) return { cue, playing: true, paused, cueMs: n.estimateMs };
    if (n.duration > 0) return { cue, progress: n.seconds / n.duration, playing: true, paused };
    return { cue, playing: true, paused };
  }
  const tick = useRef(0);
  function advance(now: number) {
    const dt = tick.current ? now - tick.current : 0;
    tick.current = now;
    conductor.update(dt, following());
    return conductor.frame(reduced);
  }
  const [held, hold] = useState<{ conductor: Conductor; frame: SceneFrame } | undefined>(undefined);
  // A new scene shows its own first frame at once, never one frame of the old scene's.
  const frame = held?.conductor === conductor ? held.frame : advance(performance.now());
  useEffect(() => {
    tick.current = 0;
    hold({ conductor, frame: advance(performance.now()) });
    if (paused) return;
    let raf = 0,
      live = true;
    const step = (now: number) => {
      if (!live) return;
      const next = advance(now);
      hold({ conductor, frame: next });
      // While the narration runs there may be more to fire; after it, only while something is still moving.
      if (playing || next.animating) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
    };
  }, [conductor, cue, playing, paused]);

  // The shared sliders: the tutor's `set` actions and the student's own changes. The later one wins. Values kept
  // from an earlier visit count as older than anything the tutor does now.
  const [student, setStudent] = useState<Record<string, { value: number; at: number }>>({});
  useEffect(() => {
    setStudent(Object.fromEntries(Object.entries(stored ?? {}).map(([id, value]) => [id, { value, at: 0 }])));
    return clearExperiment;
  }, [scene]);
  const raw = Object.fromEntries(
    scene.controls.map((c) => {
      const mine = student[c.id];
      const value = mine && mine.at >= (frame.controlSeq[c.id] ?? -1) ? mine.value : (frame.controls[c.id] ?? c.value);
      return [c.id, clamp(value, c.min, c.max)];
    }),
  );
  const key = JSON.stringify(raw);
  const values = useMemo(() => raw, [key]);
  // Sliders under a drawing (no graph or experiment to report them): the tutor's next turn still sees their values.
  useEffect(() => {
    if (!hasStage(scene) && scene.controls.length)
      reportExperiment({ kind: 'sliders', controls: values, readings: {} });
  }, [scene, values]);
  const keep = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(keep.current), []);
  const change = (next: Record<string, number>) => {
    const at = conductor.stamp();
    setStudent((prior) => {
      const merged = { ...prior, ...Object.fromEntries(Object.entries(next).map(([id, value]) => [id, { value, at }])) };
      clearTimeout(keep.current);
      keep.current = setTimeout(
        () => store?.(Object.fromEntries(Object.entries(merged).map(([id, v]) => [id, v.value]))),
        400,
      );
      return merged;
    });
  };

  // Objects that follow the sliders (and time) take their values now, from the student's and the tutor's together.
  const shown = applyBindings(scene, frame, values, reduced ? 0 : conductor.time / 1000);
  shownFrame.current = shown;
  const { camera } = shown;
  const staged = hasStage(scene);
  // Beside an experiment the drawing is a strip, cropped to its own objects.
  const box = useMemo(() => (staged ? extent(scene) : undefined), [scene, staged]);
  return (
    <div className={'scene-board' + (staged ? ' with-experiment' : '') + (paused ? ' is-paused' : '')}>
      {scene.objects.length > 0 && (
        <svg
          viewBox={box ?? '0 0 ' + BOARD.width + ' ' + BOARD.height}
          role="group"
          aria-label="Teaching board"
          className="lesson-art scene-art"
        >
          <g
            transform={
              'translate(' +
              BOARD.width / 2 +
              ' ' +
              BOARD.height / 2 +
              ') scale(' +
              camera.zoom +
              ') translate(' +
              -camera.x +
              ' ' +
              -camera.y +
              ')'
            }
          >
            {shown.trails.map((t) => (
              <polyline
                key={t.key}
                className="scene-trail"
                points={t.points.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}
                stroke={'var(--' + t.tone + ')'}
              />
            ))}
            {shown.objects
              .filter((s) => s.visible)
              .map((s) => (
                <SceneItem key={s.object.id} s={s} select={select} />
              ))}
          </g>
        </svg>
      )}
      <Experiment
        scene={scene}
        frame={shown}
        values={values}
        driven={shown.driven}
        change={change}
        running={!paused}
        short={short}
        select={select}
      />
    </div>
  );
}
