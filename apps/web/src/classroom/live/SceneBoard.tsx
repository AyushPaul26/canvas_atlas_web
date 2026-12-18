// The scene board: the tutor's objects in the hand-drawn style, revealed, moved and emphasised in time with its
// voice. The picture comes from `sceneFrame` (packages/scene/src/board-timeline.ts) at the narration's position, so
// pausing holds it, and replaying or reopening the lesson shows the same board. Every object is a button: clicking it
// asks about it. Adapted from the desktop SceneCanvas and timeline.
import { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import type { BoardScene, SceneObject } from '../../../../../packages/protocol/src/board-scene';
import { BOARD } from '../../../../../packages/protocol/src/board-scene';
import {
  actionOrder,
  anchorOf,
  fired,
  sceneFrame,
  type ObjectState,
  type SceneClock,
  type SceneFrame,
} from '../../../../../packages/scene/src/board-timeline';
import { seedOf } from './Sketch';
import { MathText } from './MathText';
import { pressable } from './press';
import { flag } from '../flags';
import { Experiment } from './Experiment';
import { clearExperiment } from './experiment-state';

/** What the narrator reports: the sentence it is speaking and its position in the audio. */
export type Narration = { cue: number; seconds: number; duration: number; aside: boolean };
type Props = {
  scene: BoardScene;
  /** The sentences of this reply, to estimate timing when the voice reports no duration. */
  sentences: string[];
  /** The sentence on the board now. */
  cue: number;
  /** Whether this scene belongs to a Quick Ask answer rather than the lesson. */
  aside: boolean;
  narration?: () => Narration | undefined;
  playing: boolean;
  paused: boolean;
  select: (label: string) => void;
  /** Slider values the student set earlier on this board (kept in the lesson), and where to keep new ones. */
  stored?: Record<string, number>;
  store?: (values: Record<string, number>) => void;
};

const generator = rough.generator();
const OUTLINE = 3.2,
  HATCH = 1.15;
/** One rough path: an outline or hatching line drawn with a stroke, or a solid fill (dots). */
type Path = { d: string; stroke: string; width: number; fill: boolean; solid?: string };
const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Seconds a sentence takes to say, when the voice does not report it (about 2.6 words a second, as the desktop). */
const estimate = (sentence = '') => Math.max(1.2, sentence.trim().split(/\s+/).length / 2.6) * 1000;

function toPaths(drawable: ReturnType<typeof generator.line>): Path[] {
  return generator.toPaths(drawable).map((p) => ({
    d: p.d,
    stroke: p.stroke,
    width: p.strokeWidth,
    fill: Math.abs(p.strokeWidth - HATCH) < 0.01,
    solid: p.stroke === 'none' && p.fill && p.fill !== 'none' ? p.fill : undefined,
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

function Strokes({ list, order }: { list: Path[]; order: number }) {
  return list.map((p, i) =>
    p.solid ? (
      <path
        key={i}
        d={p.d}
        fill={p.solid}
        stroke="none"
        className="ink-written"
        style={{ animationDelay: order * 0.32 + 's' }}
      />
    ) : (
    <path
      key={i}
      d={p.d}
      stroke={p.stroke}
      strokeWidth={p.width}
      fill="none"
      pathLength={1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={p.fill ? 'ink-fill' : 'ink-line'}
      style={{ animationDelay: order * 0.32 + (p.fill ? 0.5 : i * 0.06) + 's' }}
    />
    ),
  );
}

/** One object, drawn at its state for this moment. Its paths are made once per size, so moving costs nothing. */
function SceneItem({ s, order, select }: { s: ObjectState; order: number; select: (label: string) => void }) {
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
  const centre = o.kind === 'rect' ? [(w ?? 0) / 2, (h ?? 0) / 2] : [0, 0];
  const transform =
    'translate(' + dx + ' ' + dy + ')' + (s.rotation ? ' rotate(' + s.rotation + ' ' + centre[0] + ' ' + centre[1] + ')' : '');
  const size = s.size ?? (o.kind === 'equation' ? 26 : 22);
  const text = o.text ?? o.label;
  return (
    <g
      data-object={o.id}
      className={'ink-shape scene-item ' + (s.current ? 'now' : 'before') + (s.highlighted ? ' lit' : '')}
      transform={transform}
      opacity={s.opacity}
      {...pressable(o.label, () => select(o.label))}
    >
      <title>{o.label}</title>
      {o.kind === 'text' ? (
        <text
          x={0}
          y={size / 3}
          textAnchor="middle"
          className="ink-label"
          style={{ fontSize: size, fill: 'var(--' + o.tone + ')', animationDelay: order * 0.32 + 's' }}
        >
          {text}
        </text>
      ) : o.kind === 'equation' ? (
        <foreignObject
          x={-Math.min(440, text.length * size * 0.36 + 30)}
          y={-size}
          width={Math.min(880, text.length * size * 0.72 + 60)}
          height={size * 2.2}
          className="scene-equation"
        >
          <div
            className="ink-written"
            style={{ fontSize: size, color: 'var(--' + o.tone + ')', animationDelay: order * 0.32 + 's' }}
          >
            <MathText text={text} />
          </div>
        </foreignObject>
      ) : (
        <Strokes list={paths} order={order} />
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

export function SceneBoard({ scene, sentences, cue, aside, narration, playing, paused, select, stored, store }: Props) {
  const reduced = useMemo(reducedMotion, []);
  const order = useMemo(() => actionOrder(scene), [scene]);
  // When each action fired, on a clock that stops while the lesson is paused.
  const firedAt = useRef(new Map<number, number>());
  const first = useRef(true);
  const clockRef = useRef({ paused: 0, since: 0 });
  const cueStart = useRef({ cue: -1, at: 0 });
  const progressRef = useRef(0);
  const now = () => performance.now() - clockRef.current.paused;
  useEffect(() => {
    firedAt.current = new Map();
    first.current = true;
  }, [scene]);
  useEffect(() => {
    if (paused) clockRef.current.since = performance.now();
    else if (clockRef.current.since) {
      clockRef.current.paused += performance.now() - clockRef.current.since;
      clockRef.current.since = 0;
    }
  }, [paused]);

  /** Where narration is in this scene's sentences. */
  function clock(): SceneClock {
    if (cueStart.current.cue !== cue) cueStart.current = { cue, at: now() };
    const n = narration?.();
    let progress: number;
    if (paused) progress = progressRef.current;
    else if (!playing) progress = 1;
    else if (n && n.aside === aside && n.cue === cue && n.duration > 0) progress = n.seconds / n.duration;
    else progress = (now() - cueStart.current.at) / estimate(sentences[cue]);
    progress = Math.max(0, Math.min(1, progress));
    progressRef.current = progress;
    return { cue, progress };
  }
  function evaluate(): SceneFrame {
    const c = clock(),
      t = now();
    for (const { action, index } of order) {
      if (firedAt.current.has(index) || !fired(action, c)) continue;
      // On opening a board, what was already said has happened; only the sentence being spoken animates.
      const done = first.current && (action.cue < c.cue || !playing);
      firedAt.current.set(index, done ? -Infinity : t);
    }
    first.current = false;
    return sceneFrame(scene, c, (i) => t - (firedAt.current.get(i) ?? t), reduced);
  }
  const [frame, setFrame] = useState<SceneFrame>(evaluate);
  useEffect(() => {
    setFrame(evaluate());
    if (paused) return;
    let raf = 0,
      live = true;
    const tick = () => {
      if (!live) return;
      const next = evaluate();
      setFrame(next);
      // Only while something is still to happen: an action not yet fired, or a motion still running.
      if (next.pending) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
    };
  }, [scene, cue, playing, paused]);

  // The shared sliders: the tutor's `set` actions and the student's own changes. The later one wins. Values kept
  // from an earlier visit count as older than anything the tutor does now.
  const [student, setStudent] = useState<Record<string, { value: number; at: number }>>({});
  useEffect(() => {
    setStudent(Object.fromEntries(Object.entries(stored ?? {}).map(([id, value]) => [id, { value, at: 0 }])));
    return clearExperiment;
  }, [scene]);
  const raw = Object.fromEntries(
    scene.controls.map((c) => {
      const mine = student[c.id],
        index = frame.controlActions[c.id];
      const tutor = index === undefined ? -Infinity : (firedAt.current.get(index) ?? -Infinity);
      const value = mine && mine.at >= tutor ? mine.value : frame.controls[c.id];
      return [c.id, Math.max(c.min, Math.min(c.max, value))];
    }),
  );
  const key = JSON.stringify(raw);
  const values = useMemo(() => raw, [key]);
  const keep = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(keep.current), []);
  const change = (next: Record<string, number>) => {
    const at = now();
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

  const { camera } = frame;
  let rank = 0;
  const experiment = !!(scene.graph || scene.physics || scene.space || scene.orbits || scene.controls.length);
  // Beside an experiment the drawing is a strip, cropped to its own objects.
  const box = useMemo(() => (experiment ? extent(scene) : undefined), [scene, experiment]);
  return (
    <div className={'scene-board' + (experiment ? ' with-experiment' : '')}>
      {scene.objects.length > 0 && (
        <svg
          viewBox={box ?? '0 0 ' + BOARD.width + ' ' + BOARD.height}
          role="group"
          aria-label="Teaching board"
          className="lesson-art live-sketch ink-board"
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
            {frame.objects
              .filter((s) => s.visible)
              .map((s) => (
                <SceneItem key={s.object.id} s={s} order={s.current ? rank++ : 0} select={select} />
              ))}
          </g>
        </svg>
      )}
      <Experiment scene={scene} frame={frame} values={values} change={change} running={!paused} select={select} />
    </div>
  );
}
