// An explorable graph on the board: the desktop maths engine (`createMathModelSession`) computes it from the scene's
// graph and controls, and JSXGraph draws it, as the desktop MathStage does. JSXGraph only receives numbers: it never
// parses a model's text. Points with a drag control can be moved; the student and the tutor share the controls.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import JXG from 'jsxgraph';
import type { MathFrame } from '../../../../../packages/protocol/src/math-model';
import {
  engineControls,
  graphModel,
  type SceneControl,
  type SceneGraph,
} from '../../../../../packages/protocol/src/board-scene';
import { usesTime } from '../../../../../packages/protocol/src/expression';
import { createMathModelSession } from '../../../../../packages/simulation/src/math-model';
import { reportExperiment } from './experiment-state';

type Props = {
  graph: SceneGraph;
  controls: SceneControl[];
  values: Record<string, number>;
  change: (values: Record<string, number>) => void;
  running: boolean;
  select: (label: string) => void;
};
const tones = ['--sky', '--gold', '--mint', '--rose', '--violet'];
const snap = (v: number, c: MathFrame['controls'][number]) => {
  const bounded = Math.max(c.min, Math.min(c.max, v));
  const stepped = c.step ? c.min + Math.round((bounded - c.min) / c.step) * c.step : bounded;
  return Number(Math.max(c.min, Math.min(c.max, stepped)).toPrecision(12));
};

export function GraphStage({ graph, controls, values, change, running, select }: Props) {
  const built = useMemo(() => {
    try {
      const model = graphModel(graph, controls);
      return { model, timed: [...model.plots.map((p) => p.expression), ...model.points.flatMap((p) => [p.x, p.y])].some(usesTime) };
    } catch {
      return undefined;
    }
  }, [graph, controls]);
  const session = useMemo(() => {
    if (!built) return undefined;
    try {
      return createMathModelSession(built.model, engineControls(controls), {});
    } catch {
      return undefined;
    }
  }, [built, controls]);
  useEffect(() => () => session?.dispose(), [session]);
  const [frame, setFrame] = useState<MathFrame | undefined>(() => session?.render().state as MathFrame | undefined);
  // The engine follows the shared controls; a value it refuses keeps the last accepted graph.
  useEffect(() => {
    if (!session) return setFrame(undefined);
    try {
      const result = session.input(values);
      setFrame(result.state as MathFrame);
      reportExperiment({ kind: 'graph', controls: values, readings: result.measurements ?? {} });
    } catch {
      /* Out of range: the slider snaps back on the next change. */
    }
  }, [session, values]);
  // Graphs that use time (t) animate while the lesson runs.
  useEffect(() => {
    if (!session || !built?.timed || !running) return;
    const id = setInterval(() => {
      try {
        let result = session.step();
        result = session.step();
        setFrame(result.state as MathFrame);
      } catch {
        clearInterval(id);
      }
    }, 33);
    return () => clearInterval(id);
  }, [session, built, running]);

  const host = useRef<HTMLDivElement>(null);
  const latest = useRef({ change, select });
  latest.current = { change, select };
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !frame) return;
    const css = getComputedStyle(el),
      colour = (name: string) => css.getPropertyValue(name).trim() || '#a7ccff';
    const ink = colour('--muted'),
      grid = colour('--line');
    let board: JXG.Board | undefined,
      observer: ResizeObserver | undefined,
      gone = false;
    try {
      // JSXGraph's own resize observer is off: it can fire after the board is freed. This component resizes it.
      const options: Partial<JXG.BoardAttributes> & { keyboard: { enabled: boolean } } = {
        resize: { enabled: false, throttle: 100 },
        title: 'Graph',
        renderer: 'svg',
        boundingbox: [frame.bounds.left, frame.bounds.top, frame.bounds.right, frame.bounds.bottom],
        keepaspectratio: false,
        axis: true,
        grid: false,
        showCopyright: false,
        showNavigation: false,
        pan: { enabled: false },
        zoom: false,
        keyboard: { enabled: false },
        defaultAxes: {
          x: { strokeColor: ink, ticks: { strokeColor: grid, label: { strokeColor: ink, fontSize: 12, parse: false } } },
          y: { strokeColor: ink, ticks: { strokeColor: grid, label: { strokeColor: ink, fontSize: 12, parse: false } } },
        },
      };
      board = JXG.JSXGraph.initBoard(el, options);
      const active = board;
      const byId = new Map(frame.controls.map((c) => [c.id, c]));
      active.suspendUpdate();
      for (const [i, curve] of frame.curves.entries())
        for (const segment of curve.segments) {
          const line = active.create('curve', [segment.map((p) => p[0]), segment.map((p) => p[1])], {
            strokeColor: colour(tones[i % tones.length]),
            strokeWidth: 3.5,
            highlight: false,
            fixed: true,
          });
          if (curve.label) line.on('down', () => latest.current.select(curve.label!));
        }
      for (const [i, v] of frame.vectors.entries())
        active.create('arrow', [v.from, v.to], {
          strokeColor: colour(tones[(i + 1) % tones.length]),
          strokeWidth: 3,
          highlight: false,
          fixed: true,
        });
      for (const p of frame.points) {
        const point = active.create('point', [p.x, p.y], {
          name: p.label ?? '',
          withLabel: !!p.label,
          label: { strokeColor: colour('--ink'), fontSize: 14, offset: [10, 12] },
          showInfobox: false,
          size: p.drag ? 7 : 5,
          fillColor: colour('--gold'),
          strokeColor: colour('--base'),
          strokeWidth: 2,
          fixed: !p.drag,
          highlight: !!p.drag,
        });
        point.on('down', () => latest.current.select((p.label ?? p.id) + ' (' + +p.x.toFixed(2) + ', ' + +p.y.toFixed(2) + ')'));
        if (!p.drag) continue;
        const xc = p.drag.xControl ? byId.get(p.drag.xControl) : undefined,
          yc = p.drag.yControl ? byId.get(p.drag.yControl) : undefined;
        point.on('drag', () => {
          if (gone) return;
          point.setPosition(JXG.COORDS_BY_USER, [
            xc ? Math.max(xc.min, Math.min(xc.max, point.X())) : p.x,
            yc ? Math.max(yc.min, Math.min(yc.max, point.Y())) : p.y,
          ]);
        });
        point.on('up', () => {
          if (gone) return;
          const next: Record<string, number> = {};
          if (xc && Number.isFinite(point.X())) next[xc.id] = snap(point.X(), xc);
          if (yc && Number.isFinite(point.Y())) next[yc.id] = snap(point.Y(), yc);
          point.setPosition(JXG.COORDS_BY_USER, [p.x, p.y]);
          active.update();
          if (Object.keys(next).length) latest.current.change(next);
        });
      }
      active.unsuspendUpdate();
      observer = new ResizeObserver(() => {
        const box = el.getBoundingClientRect();
        if (!gone && box.width && box.height) active.resizeContainer(box.width, box.height, true);
      });
      observer.observe(el);
    } catch {
      /* The frame is still described in the readout below. */
    }
    return () => {
      gone = true;
      observer?.disconnect();
      if (board) JXG.JSXGraph.freeBoard(board);
    };
  }, [frame]);

  if (!session || !frame)
    return <p className="experiment-note">This graph could not be drawn. Ask Atlas to show it another way.</p>;
  return (
    <section className="graph-stage" aria-label="Interactive graph">
      <div ref={host} className="graph-stage-board" aria-label={'Graph of ' + (graph.plots.map((p) => p.label ?? p.y).join(', ') || 'points')} />
      <div className="experiment-readout" aria-live="polite">
        {frame.curves.map((c, i) => (
          <span key={c.id} className="experiment-key">
            <i style={{ background: 'var(' + tones[i % tones.length] + ')' }} />
            {c.label ?? graph.plots[i]?.y}
          </span>
        ))}
        {frame.points.map((p) => (
          <span key={p.id}>
            {p.label ?? p.id} ({+p.x.toFixed(2)}, {+p.y.toFixed(2)})
          </span>
        ))}
      </div>
    </section>
  );
}
