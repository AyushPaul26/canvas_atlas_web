// One model for bodies orbiting a centre, shown flat (from above) and in 3D: both views read the same positions at the
// same moment, so switching view never moves a planet. Circular orbits at a steady speed, as a teaching model.
import type { SceneOrbits } from '../../protocol/src/board-scene.ts';

export type OrbitBody = {
  id: string;
  label: string;
  /** Radians around the centre, counter-clockwise seen from above. */
  angle: number;
  /** Position in orbit units: x to the right, z toward the viewer in the flat view (down the screen). */
  x: number;
  z: number;
  /** Radians the body has turned about its own axis. */
  turn: number;
  /** Whole and part orbits completed since the start. */
  orbits: number;
  /** Whole and part turns since the start, when the body spins. */
  turns?: number;
};

export function orbitState(model: SceneOrbits, seconds: number): { bodies: OrbitBody[]; reach: number } {
  const t = Math.max(0, seconds);
  const bodies = model.bodies.map((b) => {
    const orbits = t / b.period;
    const angle = (b.start * Math.PI) / 180 + orbits * 2 * Math.PI;
    const turns = b.spin ? t / b.spin : undefined;
    return {
      id: b.id,
      label: b.label,
      angle,
      x: b.distance * Math.cos(angle),
      z: -b.distance * Math.sin(angle),
      turn: (turns ?? 0) * 2 * Math.PI,
      orbits,
      ...(turns === undefined ? {} : { turns }),
    };
  });
  return { bodies, reach: Math.max(...model.bodies.map((b) => b.distance + b.size)) };
}

/** Readings for the tutor: how far round each body has gone, in orbits (and turns). */
export function orbitReadings(model: SceneOrbits, seconds: number) {
  const readings: Record<string, number> = { time_s: Number(seconds.toFixed(2)) };
  for (const b of orbitState(model, seconds).bodies) {
    readings[b.id + '.orbits'] = Number(b.orbits.toFixed(3));
    if (b.turns !== undefined) readings[b.id + '.turns'] = Number(b.turns.toFixed(2));
  }
  return readings;
}
