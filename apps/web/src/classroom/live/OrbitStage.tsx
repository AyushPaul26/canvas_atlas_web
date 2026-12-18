// Bodies orbiting a centre, from one model (packages/scene/src/orbits.ts) shown flat from above or in 3D. Both views
// read the same positions at the same moment, so switching view never moves a planet. The student can run, pause,
// change speed and switch view; clicking a body asks about it; the tutor sees how far each body has gone round.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Pause, Play, Square } from 'lucide-react';
import type { SceneOrbits } from '../../../../../packages/protocol/src/board-scene';
import { orbitReadings, orbitState } from '../../../../../packages/scene/src/orbits';
import type { SceneFrame } from '../../../../../packages/scene/src/board-timeline';
import { SpaceStage, type Solid } from './SpaceStage';
import { reportExperiment } from './experiment-state';
import { pressable } from './press';

type Props = {
  orbits: SceneOrbits;
  marks: SceneFrame['marks'];
  view?: SceneFrame['view'];
  running: boolean;
  select: (label: string) => void;
};
const SPEEDS = [0.5, 1, 2, 4];

export function OrbitStage({ orbits, marks, view, running, select }: Props) {
  const [mode, setMode] = useState(orbits.view);
  const [play, setPlay] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [seconds, setSeconds] = useState(0);
  const clock = useRef(0);
  useEffect(() => {
    clock.current = 0;
    setSeconds(0);
    setMode(orbits.view);
  }, [orbits]);
  useEffect(() => {
    if (!running || !play) return;
    let raf = 0,
      last = performance.now(),
      shown = 0;
    const tick = (now: number) => {
      clock.current += (Math.min(100, now - last) / 1000) * speed;
      last = now;
      // About 30 updates a second is smooth enough, and keeps the rest of the page calm.
      if (now - shown > 33) {
        shown = now;
        setSeconds(clock.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, play, speed, orbits]);
  useEffect(() => {
    reportExperiment({ kind: 'orbits', controls: { speed }, readings: orbitReadings(orbits, seconds) });
  }, [orbits, seconds, speed]);

  const state = useMemo(() => orbitState(orbits, seconds), [orbits, seconds]);
  const seen = (id: string) => marks[id] ?? { visible: true, highlighted: false };
  const first = state.bodies[0],
    named = orbits.bodies[0];
  return (
    <section className="orbit-stage" aria-label="Orbit model">
      {mode === 'flat' ? (
        <Flat orbits={orbits} state={state} seen={seen} select={select} />
      ) : (
        <Space3D orbits={orbits} state={state} seen={seen} view={view} select={select} />
      )}
      <div className="experiment-bar">
        <button type="button" onClick={() => setPlay(!play)} aria-label={play ? 'Pause orbits' : 'Run orbits'}>
          {play ? <Pause /> : <Play />} {play ? 'Pause' : 'Run'}
        </button>
        <label className="orbit-speed">
          Speed
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Orbit speed">
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setMode(mode === 'flat' ? '3d' : 'flat')}>
          {mode === 'flat' ? <Box /> : <Square />} {mode === 'flat' ? '3D view' : 'Flat view'}
        </button>
        <span className="experiment-readout" aria-live="off">
          {named.label}: {first.orbits.toFixed(2)} {orbits.unit ? '× ' + orbits.unit : 'orbits'}
        </span>
      </div>
    </section>
  );
}

type ViewProps = {
  orbits: SceneOrbits;
  state: ReturnType<typeof orbitState>;
  seen: (id: string) => { visible: boolean; highlighted: boolean };
  select: (label: string) => void;
};

/** From above: rings, the centre and each body, in the board's hand-drawn colours. */
function Flat({ orbits, state, seen, select }: ViewProps) {
  const scale = 190 / state.reach,
    cx = 320,
    cy = 210;
  const centre = seen('centre');
  return (
    <svg viewBox="0 0 640 420" className="orbit-flat" role="group" aria-label="Orbits seen from above">
      {orbits.bodies.map((b) => (
        <circle key={'ring-' + b.id} cx={cx} cy={cy} r={b.distance * scale} className="orbit-ring" />
      ))}
      {centre.visible && (
        <g className={'orbit-body' + (centre.highlighted ? ' lit' : '')} {...pressable(orbits.centre.label, () => select(orbits.centre.label))}>
          <circle cx={cx} cy={cy} r={Math.max(8, orbits.centre.size * 16)} fill={'var(--' + orbits.centre.tone + ')'} />
          <text x={cx} y={cy + Math.max(8, orbits.centre.size * 16) + 18} textAnchor="middle" className="orbit-label">
            {orbits.centre.label}
          </text>
        </g>
      )}
      {state.bodies.map((p, i) => {
        const b = orbits.bodies[i],
          s = seen(b.id),
          r = Math.max(6, b.size * 24);
        if (!s.visible) return null;
        const x = cx + p.x * scale,
          y = cy + p.z * scale;
        return (
          <g key={b.id} data-body={b.id} className={'orbit-body' + (s.highlighted ? ' lit' : '')} {...pressable(b.label, () => select(b.label))}>
            <circle cx={x} cy={y} r={r} fill={'var(--' + b.tone + ')'} />
            {/* A marker on the surface shows the body turning, when it spins. */}
            {b.spin && <circle cx={x + r * 0.6 * Math.cos(p.turn)} cy={y - r * 0.6 * Math.sin(p.turn)} r={Math.max(1.6, r * 0.22)} className="orbit-marker" />}
            <text x={x} y={y - r - 7} textAnchor="middle" className="orbit-label">
              {b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** The same bodies in 3D: the centre glows, rings lie flat, each body sits where the flat view puts it. */
function Space3D({ orbits, state, seen, view, select }: ViewProps & { view?: SceneFrame['view'] }) {
  const solids: Solid[] = [
    {
      id: 'centre',
      kind: 'sphere',
      label: orbits.centre.label,
      position: [0, 0, 0],
      scale: Array(3).fill(orbits.centre.size * 0.9) as [number, number, number],
      tone: orbits.centre.tone,
      glow: true,
      segments: 32,
      ...seen('centre'),
    },
    ...orbits.bodies.flatMap((b, i): Solid[] => {
      const p = state.bodies[i];
      return [
        {
          id: 'ring-' + b.id,
          kind: 'ring',
          position: [0, 0, 0],
          scale: [b.distance, 1, b.distance],
          tone: 'ink',
          visible: seen(b.id).visible,
          highlighted: false,
        },
        {
          id: b.id,
          kind: 'sphere',
          label: b.label,
          position: [p.x, 0, p.z],
          rotation: [0, p.turn, 0],
          scale: Array(3).fill(b.size) as [number, number, number],
          tone: b.tone,
          segments: 24,
          ...seen(b.id),
        },
      ];
    }),
  ];
  const reach = state.reach;
  return (
    <SpaceStage
      label="Orbits in 3D"
      solids={solids}
      camera={{ position: [0, reach * 0.9, reach * 1.9], target: [0, 0, 0] }}
      view={view}
      description={
        orbits.centre.label + ' with ' + orbits.bodies.map((b) => b.label).join(', ') + ' moving round it, seen in 3D.'
      }
      select={select}
    />
  );
}
