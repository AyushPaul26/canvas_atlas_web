// The teacher's hand-drawn board style: rough strokes that draw themselves as Atlas speaks, light hatched
// fills, labels written in, the current sentence's shapes emphasised and a gentle camera push toward them.
// Everything is drawn in code from the validated reply. No images are generated.
import { useMemo, type KeyboardEvent } from 'react';
import rough from 'roughjs';
import type { Reply } from '../../../../../packages/protocol/src/live-classroom';

type Shape = NonNullable<Reply['drawing']>[number];
type Mark = Reply['marks'][number];
type Path = { d: string; stroke: string; width: number; fill: boolean };

const generator = rough.generator();
const OUTLINE = 3.2,
  HATCH = 1.15;

/** A stable seed per object, so a shape keeps exactly the same wobble every time it is drawn. */
export function seedOf(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 2147483646) + 1;
}

function paths(drawable: ReturnType<typeof generator.line>, fillWeight = HATCH): Path[] {
  return generator.toPaths(drawable).map((p) => ({
    d: p.d,
    stroke: p.stroke,
    width: p.strokeWidth,
    fill: Math.abs(p.strokeWidth - fillWeight) < 0.01,
  }));
}

function arrowHead(x: number, y: number, angle: number, color: string, seed: number) {
  const size = 17,
    spread = 0.45;
  return paths(
    generator.linearPath(
      [
        [x - size * Math.cos(angle - spread), y - size * Math.sin(angle - spread)],
        [x, y],
        [x - size * Math.cos(angle + spread), y - size * Math.sin(angle + spread)],
      ],
      { seed, roughness: 0.8, stroke: color, strokeWidth: OUTLINE },
    ),
  );
}

/** Rough SVG paths for one validated sketch shape. Labels are text and have no paths. */
export function shapePaths(s: Shape): Path[] {
  const color = 'var(--' + s.tone + ')';
  const base = { seed: seedOf(s.id), roughness: 1.15, bowing: 0.9, stroke: color, strokeWidth: OUTLINE };
  const filled = { ...base, fill: color, fillStyle: 'hachure', hachureGap: 11, fillWeight: HATCH, hachureAngle: -41 };
  const [[x, y], [x2, y2] = [x, y]] = s.points;
  switch (s.kind) {
    case 'line':
      return paths(generator.line(x, y, x2, y2, base));
    case 'arrow':
      return [...paths(generator.line(x, y, x2, y2, base)), ...arrowHead(x2, y2, Math.atan2(y2 - y, x2 - x), color, base.seed + 1)];
    case 'box':
      return paths(generator.rectangle(Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x), Math.abs(y2 - y), filled));
    case 'ellipse':
      return paths(generator.ellipse((x + x2) / 2, (y + y2) / 2, Math.abs(x2 - x), Math.abs(y2 - y), filled));
    case 'path': {
      const first = s.points[0],
        last = s.points[s.points.length - 1];
      const closed = s.points.length > 2 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 14;
      return closed
        ? paths(generator.polygon(s.points, filled))
        : paths(generator.curve(s.points, base));
    }
    default:
      return [];
  }
}

const press = (choose: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    choose();
  }
};

/** Bounding box centre of the shapes in the current sentence, for the camera push. */
function focusOf(points: [number, number][]) {
  if (!points.length) return undefined;
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] as const;
}

function Strokes({ list, order }: { list: Path[]; order: number }) {
  // Shapes in one sentence draw one after another; within a shape the outline comes before its hatching.
  return list.map((p, i) => (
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
      style={{ animationDelay: order * 0.38 + (p.fill ? 0.55 : i * 0.08) + 's' }}
    />
  ));
}

export function SketchDrawing({ r, cue, select }: { r: Reply; cue: number; select: (label: string) => void }) {
  const shown = (r.drawing ?? []).filter((s) => s.cue <= cue);
  const drawn = useMemo(() => new Map((r.drawing ?? []).map((s) => [s.id, shapePaths(s)])), [r.drawing]);
  const focus = focusOf(shown.filter((s) => s.cue === cue).flatMap((s) => s.points));
  let order = 0;
  return (
    <svg viewBox="0 0 900 450" role="group" aria-label="Live sketch" className="lesson-art live-sketch ink-board">
      <g
        className="sketch-camera"
        style={focus ? { transformOrigin: focus[0] + 'px ' + focus[1] + 'px', transform: 'scale(1.035)' } : undefined}
      >
        {shown.map((s) => {
          const now = s.cue === cue;
          const rank = now ? order++ : 0;
          const [[x, y]] = s.points;
          const size = Math.max(16, Math.min(27, 1200 / s.label.length));
          const labelX = Math.max(8, Math.min(890 - Math.min(875, s.label.length * size * 0.6), x)),
            labelY = Math.min(434, Math.max(28, y));
          return (
            <g
              data-object={s.id}
              key={s.id}
              className={'ink-shape ' + (now ? 'now' : 'before')}
              tabIndex={0}
              aria-label={s.label}
              role="button"
              onKeyDown={press(() => select(s.label))}
              onClick={() => select(s.label)}
            >
              <title>{s.label}</title>
              {s.kind === 'label' ? (
                <text
                  x={labelX}
                  y={labelY}
                  className="ink-label"
                  style={{ fontSize: size, fill: 'var(--' + s.tone + ')', animationDelay: rank * 0.38 + 's' }}
                >
                  {s.label}
                </text>
              ) : (
                <Strokes list={drawn.get(s.id) ?? []} order={rank} />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

export function SketchDiagram({ r, cue, select }: { r: Reply; cue: number; select: (label: string) => void }) {
  const shown = r.marks.filter((m) => m.cue <= cue);
  const x = (col: number) => 145 + col * 305,
    y = (row: number) => 75 + row * 150;
  const boxes = useMemo(
    () =>
      new Map(
        r.marks.map((m: Mark) => {
          const color = 'var(--sky)';
          const options = {
            seed: seedOf(m.id),
            roughness: 1,
            bowing: 0.8,
            stroke: color,
            strokeWidth: 2.6,
            fill: color,
            fillStyle: 'hachure',
            hachureGap: 12,
            fillWeight: HATCH,
            hachureAngle: -41,
          };
          const drawn =
            m.shape === 'text'
              ? []
              : m.shape === 'circle'
                ? paths(generator.ellipse(0, 0, 238, 106, options))
                : paths(generator.rectangle(-119, -53, 238, 106, options));
          return [m.id, drawn] as const;
        }),
      ),
    [r.marks],
  );
  const focus = focusOf(shown.filter((m) => m.cue === cue).map((m) => [x(m.column), y(m.row)] as [number, number]));
  let order = 0;
  return (
    <svg className="lesson-art ink-board" viewBox="0 0 900 450" role="group" aria-label="Interactive diagram">
      <g
        className="sketch-camera"
        style={focus ? { transformOrigin: focus[0] + 'px ' + focus[1] + 'px', transform: 'scale(1.035)' } : undefined}
      >
        {shown.map((m) => {
          const origin = shown.find((k) => k.id === m.from);
          if (!origin) return null;
          const dx = x(m.column) - x(origin.column),
            dy = y(m.row) - y(origin.row);
          const scale = 1 / Math.max(Math.abs(dx / 125), Math.abs(dy / 59));
          const x1 = x(origin.column) + dx * scale,
            y1 = y(origin.row) + dy * scale,
            x2 = x(m.column) - dx * scale,
            y2 = y(m.row) - dy * scale;
          const seed = seedOf('edge-' + m.id);
          const edge = [
            ...paths(generator.line(x1, y1, x2, y2, { seed, roughness: 0.9, stroke: 'var(--sky)', strokeWidth: 2.4 })),
            ...arrowHead(x2, y2, Math.atan2(y2 - y1, x2 - x1), 'var(--sky)', seed + 1),
          ];
          return (
            <g key={'edge-' + m.id} className={'ink-shape ' + (m.cue === cue ? 'now' : 'before')}>
              <Strokes list={edge} order={0} />
            </g>
          );
        })}
        {shown.map((m) => {
          const now = m.cue === cue;
          const rank = now ? order++ : 0;
          return (
            <g
              key={m.id}
              data-object={m.id}
              className={'ink-shape ' + (now ? 'now' : 'before')}
              transform={'translate(' + x(m.column) + ' ' + y(m.row) + ')'}
              onClick={() => select(m.label)}
              tabIndex={0}
              role="button"
              aria-label={m.label}
              onKeyDown={press(() => select(m.label))}
            >
              <Strokes list={boxes.get(m.id) ?? []} order={rank} />
              <foreignObject x="-111" y="-49" width="222" height="98">
                <div className="diagram-label ink-written" style={{ animationDelay: rank * 0.38 + 0.3 + 's' }}>
                  {m.label}
                </div>
              </foreignObject>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
