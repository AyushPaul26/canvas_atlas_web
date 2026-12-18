// A mechanics experiment on the board: the desktop physics engine runs in a Web Worker (in the page when workers are
// unavailable) and this draws its frames. The student can run, pause and reset it, and move its sliders; clicking a
// body asks about it with its current speed and position.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { SceneEntity } from '../../../../../packages/protocol/src/core';
import { engineControls, type SceneControl, type ScenePhysics } from '../../../../../packages/protocol/src/board-scene';
import type { PhysicsIn, PhysicsOut } from './physics-runner';
import { reportExperiment } from './experiment-state';
import { pressable } from './press';

type Props = {
  physics: ScenePhysics;
  controls: SceneControl[];
  values: Record<string, number>;
  /** The lesson is playing (not paused): the experiment may run. */
  running: boolean;
  select: (label: string) => void;
};
type Channel = { send: (m: PhysicsIn) => void; close: () => void };

/** A worker when the browser has one; otherwise the same runner in the page. */
function connect(receive: (m: PhysicsOut) => void): Channel {
  if (typeof Worker !== 'undefined') {
    try {
      const worker = new Worker(new URL('./physics.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<PhysicsOut>) => receive(e.data);
      worker.onerror = () => receive({ type: 'error', message: 'The experiment could not start.' });
      return { send: (m) => worker.postMessage(m), close: () => worker.terminate() };
    } catch {
      /* Fall back to the page. */
    }
  }
  let queued: PhysicsIn[] = [],
    runner: { receive: (m: PhysicsIn) => void } | undefined,
    closed = false;
  void Promise.all([import('./physics-runner'), import('../../../../../packages/simulation/src/physics-model')]).then(
    ([{ physicsRunner }, { createPhysicsModelSession }]) => {
      if (closed) return;
      runner = physicsRunner(createPhysicsModelSession, receive);
      for (const m of queued) runner.receive(m);
      queued = [];
    },
  );
  return {
    send: (m) => (runner ? runner.receive(m) : queued.push(m)),
    close: () => {
      closed = true;
      runner?.receive({ type: 'stop' });
    },
  };
}

/** The view box around everything in the first frame, so bodies are seen falling into it. */
function fit(entities: SceneEntity[]) {
  const xs: number[] = [],
    ys: number[] = [];
  for (const e of entities) {
    const w = e.width ?? 0,
      h = e.height ?? 0,
      r = e.radius ?? 0;
    xs.push(e.x - r, e.x + w + r);
    ys.push(e.y - r, e.y + h + r);
    for (let i = 0; i + 1 < (e.points?.length ?? 0); i += 2) {
      xs.push(e.x + e.points![i]);
      ys.push(e.y + e.points![i + 1]);
    }
  }
  if (!xs.length) return '0 0 900 450';
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const w = Math.max(400, (right - left) * 1.25),
    h = Math.max(240, (bottom - top) * 1.35, w / 2.4);
  return [left + (right - left) / 2 - w / 2, top + (bottom - top) / 2 - h * 0.55, w, h].map((v) => +v.toFixed(1)).join(' ');
}

export function PhysicsStage({ physics, controls, values, running, select }: Props) {
  const [frame, setFrame] = useState<Extract<PhysicsOut, { type: 'frame' }> | undefined>();
  const [error, setError] = useState('');
  const [view, setView] = useState<string>();
  const [play, setPlay] = useState(true);
  const channel = useRef<Channel | undefined>(undefined);
  const labels = useMemo(() => new Map(physics.bodies.map((b) => [b.id, b.label ?? b.id])), [physics]);
  useEffect(() => {
    // The last frame stays on the board until the new experiment's first frame arrives.
    let first = true;
    setError('');
    const c = connect((m) => {
      if (m.type === 'error') return setError(m.message);
      setFrame(m);
      if (first) setView(fit(m.entities));
      first = false;
      reportExperiment({ kind: 'physics', controls: values, readings: m.measurements });
    });
    channel.current = c;
    c.send({
      type: 'start',
      model: { version: 1, kind: 'physics', ...physics },
      controls: engineControls(controls),
      values,
      run: running && play,
    });
    return () => c.close();
    // The experiment restarts only for a new scene; control values arrive as input below.
  }, [physics, controls]);
  useEffect(() => channel.current?.send({ type: 'input', values }), [values]);
  useEffect(() => channel.current?.send({ type: 'run', run: running && play }), [running, play]);

  if (error) return <p className="experiment-note">{error} Reset to try again, or ask Atlas about it.</p>;
  const readings = frame?.measurements ?? {};
  const time = Number(readings.time_s ?? 0);
  return (
    <section className="physics-stage" aria-label="Mechanics experiment">
      <svg viewBox={view ?? '0 0 900 450'} className="physics-board" role="group" aria-label="Experiment">
        {frame?.entities.map((e) => {
          const body = e.id.startsWith('body:') ? e.id.slice(5) : undefined;
          // A body is a button (in a group: browsers expose roles on groups, not on bare shapes).
          const ask = body ? { 'data-body': body, ...pressable(labels.get(body) ?? body, () => select(labels.get(body) ?? body)) } : {};
          if (e.kind === 'circle')
            return (
              <g key={e.id} {...ask}>
                <circle cx={e.x} cy={e.y} r={e.radius} fill={e.fill} fillOpacity={0.35} stroke={e.stroke} strokeWidth={3} />
              </g>
            );
          if (e.kind === 'rect')
            return (
              <g key={e.id} {...ask}>
                <rect
                  x={0}
                  y={0}
                  width={e.width}
                  height={e.height}
                  transform={'translate(' + e.x + ' ' + e.y + ') rotate(' + (e.rotation ?? 0) + ')'}
                  fill={e.fill}
                  fillOpacity={0.35}
                  stroke={e.stroke}
                  strokeWidth={3}
                />
              </g>
            );
          if (e.kind === 'line' && e.points)
            return (
              <line
                key={e.id}
                x1={e.x + e.points[0]}
                y1={e.y + e.points[1]}
                x2={e.x + e.points[2]}
                y2={e.y + e.points[3]}
                stroke="var(--muted)"
                strokeWidth={2}
              />
            );
          if (e.kind === 'text')
            return (
              <text key={e.id} x={e.x} y={e.y + (e.fontSize ?? 16)} className="physics-label" fontSize={e.fontSize ?? 16}>
                {e.text}
              </text>
            );
          return null;
        })}
      </svg>
      <div className="experiment-bar">
        <button type="button" onClick={() => setPlay(!play)} aria-label={play ? 'Pause experiment' : 'Run experiment'}>
          {play ? <Pause /> : <Play />} {play ? 'Pause' : 'Run'}
        </button>
        <button type="button" onClick={() => channel.current?.send({ type: 'reset' })}>
          <RotateCcw /> Reset
        </button>
        <span className="experiment-readout" aria-live="off">
          t = {time.toFixed(1)} s
          {readings.translational_energy_J !== undefined && (
            <> · energy {Number(readings.translational_energy_J).toFixed(1)} J</>
          )}
        </span>
      </div>
    </section>
  );
}
