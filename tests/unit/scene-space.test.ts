// 3D scenes and orbits: validated like the rest of the scene, driven by the same timeline, and orbits computed once
// for both the flat and the 3D view.
import { describe, expect, test } from 'vitest';
import { boardSceneSchema } from '../../packages/protocol/src/board-scene';
import { Conductor, settledFrame } from '../../packages/scene/src/board-timeline';
import { directScene } from '../../packages/scene/src/board-director';
import { orbitReadings, orbitState } from '../../packages/scene/src/orbits';

const cell = {
  space: {
    nodes: [
      { id: 'wall', kind: 'sphere', label: 'Cell membrane', position: [0, 0, 0], scale: [6, 6, 6], tone: 'wireframe' },
      { id: 'nucleus', kind: 'sphere', label: 'Nucleus', position: [0, 0, 0], scale: [2, 2, 2], tone: 'violet' },
      { id: 'cargo', kind: 'box', label: 'Protein', position: [2, 0, 0], scale: [0.4, 0.4, 0.4], tone: 'gold' },
    ],
    camera: { position: [0, 4, 12], target: [0, 0, 0] },
    description: 'A cell with its nucleus in the middle and a protein leaving it.',
  },
  actions: [
    { do: 'highlight', target: 'nucleus', cue: 0 },
    { do: 'show', target: 'cargo', cue: 1 },
    { do: 'move', target: 'cargo', xyz: [5, 0, 0], cue: 1, at: 0.5, ms: 1000 },
    { do: 'view', xyz: [8, 2, 8], cue: 1, ms: 0 },
  ],
};
const solar = {
  orbits: {
    centre: { label: 'Sun' },
    bodies: [
      { id: 'earth', label: 'Earth', distance: 3, period: 10, size: 0.3, spin: 1 },
      { id: 'mars', label: 'Mars', distance: 4.5, period: 19, size: 0.25, tone: 'rose', start: 90 },
    ],
    unit: 'one year',
  },
  actions: [{ do: 'highlight', target: 'earth', cue: 0 }, { do: 'hide', target: 'mars', cue: 0 }],
};

describe('3D scenes', () => {
  test('a valid 3D scene parses, and its actions reach shapes, positions and the camera', () => {
    const scene = boardSceneSchema.parse(cell);
    const sentences = ['Here is the nucleus.', 'A protein leaves it.'];
    const first = settledFrame(scene, sentences, 0);
    expect(first.marks.nucleus.highlighted).toBe(true);
    expect(first.marks.cargo.visible).toBe(false);
    expect(first.view).toBeUndefined();
    // The second sentence: the protein appears, then moves out over a second, and the camera is placed.
    const conductor = new Conductor(directScene(scene, sentences));
    conductor.update(0, { cue: 1, progress: 0.6, playing: true, paused: false });
    conductor.update(250, { cue: 1, progress: 0.7, playing: true, paused: false });
    conductor.update(250, { cue: 1, progress: 0.8, playing: true, paused: false });
    const mid = conductor.frame();
    expect(mid.marks.cargo.visible).toBe(true);
    expect(mid.positions.cargo[0]).toBeCloseTo(3.5, 5);
    expect(mid.view).toEqual([8, 2, 8]);
  });
  test.each([
    [{ ...cell, actions: [{ do: 'move', target: 'cargo', to: [1, 1], cue: 0 }] }, /moves to xyz/],
    [{ ...cell, actions: [{ do: 'view', cue: 0 }] }, /needs xyz/],
    [{ actions: [{ do: 'view', xyz: [1, 1, 1], cue: 0 }] }, /needs a 3D scene/],
    [{ ...cell, space: { ...cell.space, description: '' } }, /too_small|at least/],
    [{ ...cell, space: { ...cell.space, nodes: [{ ...cell.space.nodes[0], kind: 'teapot' }] } }, /Invalid option|invalid_value/],
    [{ ...cell, orbits: solar.orbits }, /at most one/],
  ])('an invalid 3D scene is refused', (raw, reason) => {
    const r = boardSceneSchema.safeParse(raw);
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(reason);
  });
});

describe('orbits', () => {
  test('one model gives the same positions to both views, at a steady speed', () => {
    const scene = boardSceneSchema.parse(solar);
    const start = orbitState(scene.orbits!, 0);
    expect(start.bodies[0]).toMatchObject({ x: 3, orbits: 0 });
    expect(start.bodies[1].x).toBeCloseTo(0, 9);
    expect(start.bodies[1].z).toBeCloseTo(-4.5, 9);
    const quarter = orbitState(scene.orbits!, 2.5);
    expect(quarter.bodies[0].x).toBeCloseTo(0, 9);
    expect(quarter.bodies[0].z).toBeCloseTo(-3, 9);
    expect(quarter.bodies[0].turns).toBeCloseTo(2.5, 9);
    expect(quarter.reach).toBeCloseTo(4.75, 9);
    expect(orbitReadings(scene.orbits!, 15)).toMatchObject({ 'earth.orbits': 1.5, 'mars.orbits': 0.789, 'earth.turns': 15 });
  });
  test('the timeline lights and hides bodies by name', () => {
    const scene = boardSceneSchema.parse(solar);
    const f = settledFrame(scene, ['Earth goes round the Sun.'], 0);
    expect(f.marks.earth).toEqual({ visible: true, highlighted: true });
    expect(f.marks.mars.visible).toBe(false);
    expect(f.marks.centre.visible).toBe(true);
  });
});
