// Performing a scene: the conductor follows the narration through the director's plan on one scene clock. Pause holds
// the picture, resume carries on, replay performs again, a reopened lesson shows the finished board, and reduced motion
// shows each state without the movement.
import { describe, expect, test } from 'vitest';
import { boardSceneSchema, type BoardScene } from '../../packages/protocol/src/board-scene';
import { directScene } from '../../packages/scene/src/board-director';
import { along, applyBindings, Conductor, eased, portion, settledFrame, type SceneFrame } from '../../packages/scene/src/board-timeline';

const scene = (raw: unknown) => boardSceneSchema.parse(raw);
const state = (frame: SceneFrame, id: string) => frame.objects.find((o) => o.object.id === id)!;
const sentences = ['Here is the Sun.', 'Earth goes round the Sun.', 'One orbit is one year.'];
const orbit: BoardScene = scene({
  objects: [
    { id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, r: 40, tone: 'gold', fill: true },
    { id: 'ring', kind: 'ellipse', label: 'Orbit', x: 450, y: 225, w: 600, h: 300, tone: 'ink' },
    { id: 'earth', kind: 'dot', label: 'Earth', x: 750, y: 225, tone: 'sky', cue: 1 },
    { id: 'year', kind: 'text', label: 'One year', text: 'One orbit = one year', x: 450, y: 420, cue: 2 },
  ],
  actions: [
    { do: 'path', target: 'earth', cue: 1, at: 0.4, ms: 2000, ease: 'steady', trail: true, points: [[750, 225], [450, 375], [150, 225]] },
    { do: 'highlight', target: 'sun', cue: 0, at: 0.9 },
    { do: 'hide', target: 'ring', cue: 2, at: 0.5 },
  ],
});
/** A performance driven like the board drives it: small steps of the clock with the narrator's position. */
function perform(s: BoardScene, reduced = false) {
  const conductor = new Conductor(directScene(s, sentences));
  const run = (cue: number, from: number, to: number, ms: number, steps = 20) => {
    for (let i = 1; i <= steps; i++)
      conductor.update(ms / steps, { cue, progress: from + ((to - from) * i) / steps, playing: true, paused: false });
    return conductor.frame(reduced);
  };
  const rest = (ms: number, cue: number) => {
    for (let t = 0; t < ms; t += 100) conductor.update(100, { cue, playing: false, paused: false });
    return conductor.frame(reduced);
  };
  return { conductor, run, rest, frame: () => conductor.frame(reduced) };
}
const picture = (f: SceneFrame) =>
  f.objects.map((o) => [o.object.id, o.visible, Math.round(o.x), Math.round(o.y), o.highlighted, o.enter]);

describe('a performance', () => {
  test('ink draws on over time, glows while wet, and dries', () => {
    const p = perform(orbit);
    const early = p.run(0, 0, 0.1, 150, 3);
    const ring = state(early, 'ring');
    expect(ring.visible).toBe(true);
    expect(ring.enter).toBeGreaterThan(0);
    expect(ring.enter).toBeLessThan(1);
    expect(ring.wet).toBe(1);
    expect(early.animating).toBe(true);
    // The Sun waits for its word ("Here is the Sun"), and the second sentence's objects for theirs.
    expect(state(early, 'sun').visible).toBe(false);
    expect(state(early, 'earth').visible).toBe(false);
    const later = p.run(0, 0.1, 0.8, 3000);
    expect(state(later, 'ring').enter).toBe(1);
    expect(state(later, 'ring').wet).toBeLessThan(1);
    expect(state(later, 'sun').visible).toBe(true);
    expect(state(p.run(0, 0.8, 0.9, 2000), 'ring').wet).toBe(0);
  });
  test('a highlight ripples, puts the spotlight on its target for a moment, and stays lit', () => {
    const p = perform(orbit);
    p.run(0, 0, 0.96, 2000);
    // The highlight was written for 0.9, but waits until the Sun is drawn.
    expect(state(p.frame(), 'sun').highlighted).toBe(false);
    const fired = p.run(0, 0.96, 1, 400, 4);
    expect(state(fired, 'sun')).toMatchObject({ highlighted: true, light: 1 });
    expect(state(fired, 'sun').pulse).toBeGreaterThan(0);
    expect(state(fired, 'ring').light).toBeLessThan(1);
    const after = p.rest(3000, 0);
    expect(state(after, 'sun').highlighted).toBe(true);
    expect(state(after, 'sun').pulse).toBeUndefined();
    expect(state(after, 'ring').light).toBe(1);
    expect(after.animating).toBe(false);
  });
  test('a body follows its path, leaving a trail, and a hidden object fades out', () => {
    const p = perform(orbit);
    p.run(0, 0, 1, 1000);
    p.run(1, 0, 0.4, 800);
    const half = p.run(1, 0.4, 0.9, 1000);
    // Half of two seconds at a steady speed: half the way round.
    expect(state(half, 'earth').x).toBeCloseTo(450, 0);
    expect(half.trails).toHaveLength(1);
    expect(half.trails[0].points.at(-1)![0]).toBeCloseTo(450, 0);
    const end = p.run(1, 0.9, 1, 1500);
    expect([state(end, 'earth').x, state(end, 'earth').y]).toEqual([150, 225]);
    expect(end.trails[0].points).toEqual([[750, 225], [450, 375], [150, 225]]);
    p.run(2, 0, 0.5, 600);
    const leaving = p.run(2, 0.5, 0.55, 150, 3);
    expect(state(leaving, 'ring').presence).toBeLessThan(1);
    expect(state(leaving, 'ring').visible).toBe(true);
    expect(state(p.run(2, 0.55, 1, 1000), 'ring').visible).toBe(false);
  });
});

describe('pause, resume, replay and restore', () => {
  test('pause holds the picture exactly, mid-stroke; resume carries on from there', () => {
    const p = perform(orbit);
    p.run(0, 0, 1, 1200);
    p.run(1, 0, 0.4, 600);
    const before = p.run(1, 0.4, 0.6, 500);
    for (let i = 0; i < 50; i++) p.conductor.update(100, { cue: 1, progress: 0.6, playing: true, paused: true });
    expect(p.frame()).toEqual(before);
    expect(state(before, 'earth').x).toBeLessThan(750);
    expect(state(before, 'earth').x).toBeGreaterThan(450);
    const after = p.run(1, 0.6, 0.8, 500);
    expect(state(after, 'earth').x).toBeLessThan(state(before, 'earth').x);
  });
  test('replay performs again from where it is sent, and ends on the same board', () => {
    const p = perform(orbit);
    p.run(0, 0, 1, 1000);
    p.run(1, 0, 1, 2500);
    p.run(2, 0, 1, 1500);
    const first = p.rest(4000, 2);
    expect(first.animating).toBe(false);
    // "Replay" starts the narration again at the first sentence.
    const again = p.run(0, 0, 0.3, 400);
    expect(state(again, 'earth').visible).toBe(false);
    expect(state(again, 'year').visible).toBe(false);
    expect(state(again, 'ring').visible).toBe(true);
    expect(again.trails).toHaveLength(0);
    p.run(0, 0.3, 1, 800);
    p.run(1, 0, 1, 2500);
    p.run(2, 0, 1, 1500);
    expect(picture(p.rest(4000, 2))).toEqual(picture(first));
  });
  test('replaying one sentence keeps what came before it', () => {
    const p = perform(orbit);
    p.run(0, 0, 1, 1000);
    p.run(1, 0, 1, 2500);
    const back = p.run(1, 0, 0.1, 200, 2);
    expect(state(back, 'sun')).toMatchObject({ visible: true, highlighted: true, enter: 1 });
    expect(state(back, 'earth').x).toBe(750);
  });
  test('a reopened lesson shows the finished board for what was said, with nothing moving', () => {
    const p = perform(orbit);
    p.run(0, 0, 1, 1000);
    p.run(1, 0, 1, 2500);
    const played = p.rest(4000, 1);
    const reopened = settledFrame(orbit, sentences, 1);
    expect(picture(reopened)).toEqual(picture(played));
    expect(reopened.trails).toEqual(played.trails);
    expect(reopened.animating).toBe(false);
    expect(state(reopened, 'year').visible).toBe(false);
    expect(state(reopened, 'sun').wet).toBe(0);
  });
  test('opening in the middle of a lesson settles earlier sentences and performs the current one', () => {
    const conductor = new Conductor(directScene(orbit, sentences));
    conductor.update(0, { cue: 1, progress: 0, playing: true, paused: false });
    const f = conductor.frame();
    expect(state(f, 'sun')).toMatchObject({ visible: true, enter: 1, highlighted: true, wet: 0 });
    expect(state(f, 'earth').visible).toBe(false);
  });
});

describe('timing without measured audio', () => {
  test('captions time a sentence by its given length', () => {
    const conductor = new Conductor(directScene(orbit, sentences));
    const at = (ms: number) => {
      for (let t = 0; t < ms; t += 50) conductor.update(50, { cue: 1, playing: true, paused: false, cueMs: 4000 });
      return conductor.frame();
    };
    // The path is cued at 0.4 of the sentence: 1.6 s into a 4 s caption.
    expect(state(at(1500), 'earth').x).toBe(750);
    expect(state(at(600), 'earth').x).toBeLessThan(750);
  });
  test('while the voice has not started, fresh drawings wait', () => {
    const conductor = new Conductor(directScene(orbit, sentences));
    for (let i = 0; i < 30; i++) conductor.update(100, { cue: 0, progress: 0, playing: true, paused: false });
    expect(conductor.frame().objects.every((o) => !o.visible)).toBe(true);
    conductor.update(100, { cue: 0, progress: 0.3, playing: true, paused: false });
    expect(state(conductor.frame(), 'ring').visible).toBe(true);
  });
  test('a small step back in the reported position is not a replay', () => {
    const conductor = new Conductor(directScene(orbit, sentences));
    conductor.update(100, { cue: 0, progress: 0.5, playing: true, paused: false });
    conductor.update(100, { cue: 0, progress: 0.45, playing: true, paused: false });
    expect(state(conductor.frame(), 'ring').visible).toBe(true);
    expect(conductor.position?.progress).toBe(0.5);
  });
});

describe('reduced motion', () => {
  test('each state appears without the movement: no drawing-on, ripple, spotlight, or leaning camera', () => {
    const two = scene({
      objects: [
        { id: 'a', kind: 'rect', label: 'A', x: 60, y: 60, w: 100, h: 80 },
        { id: 'b', kind: 'dot', label: 'B', x: 800, y: 400, cue: 1 },
      ],
      actions: [
        { do: 'highlight', target: 'a', cue: 0, at: 0.5 },
        { do: 'move', target: 'b', to: [400, 200], cue: 1, at: 0.5, ms: 3000, trail: true },
      ],
    });
    const calm = new Conductor(directScene(two, ['Here is A.', 'And B.']));
    const lively = new Conductor(directScene(two, ['Here is A.', 'And B.']));
    for (const c of [calm, lively]) {
      c.update(50, { cue: 0, progress: 0.6, playing: true, paused: false });
      c.update(50, { cue: 1, progress: 0.9, playing: true, paused: false });
    }
    const f = calm.frame(true);
    expect(state(f, 'a')).toMatchObject({ enter: 1, wet: 0, highlighted: true, light: 1 });
    expect(state(f, 'a').pulse).toBeUndefined();
    expect(state(f, 'b')).toMatchObject({ enter: 1, x: 400, y: 200, light: 1 });
    expect(f.camera).toEqual({ x: 450, y: 225, zoom: 1 });
    expect(f.trails[0].points).toEqual([[800, 400], [400, 200]]);
    expect(f.animating).toBe(false);
    // The same moment with motion: mid-entrance, mid-move, leaning.
    const g = lively.frame(false);
    expect(state(g, 'b').enter).toBeLessThan(1);
    expect(g.camera.zoom).toBeGreaterThan(1);
    expect(g.animating).toBe(true);
  });
});

describe('sliders', () => {
  const square = scene({
    objects: [
      { id: 'sq', kind: 'rect', label: 'Square', x: 100, y: 100, w: 80, h: 80, bind: { w: 's*40', h: 's*40' } },
      { id: 'area', kind: 'equation', label: 'Area', text: 'Area = {s} × {s} = {s*s}', x: 700, y: 200 },
      { id: 'bob', kind: 'dot', label: 'Bob', x: 450, y: 300, bind: { x: '450 + 100*sin(t)', opacity: '1/(s-s)' } },
      { id: 'rod', kind: 'line', label: 'Rod', points: [[450, 100], [450, 300]], bind: { x: 's*10' } },
    ],
    controls: [{ id: 's', label: 'Side', min: 1, max: 10, value: 2 }],
    actions: [{ do: 'set', target: 's', value: 5, cue: 0, at: 0.5, ms: 1000 }],
  });
  test('objects and words follow the slider values, and an undefined value changes nothing', () => {
    const f = applyBindings(square, settledFrame(square, ['A square.'], 0), { s: 3 }, Math.PI / 2);
    expect(state(f, 'sq')).toMatchObject({ w: 120, h: 120 });
    expect(state(f, 'area').text).toBe('Area = 3 × 3 = 9');
    expect(state(f, 'bob').x).toBeCloseTo(550, 5);
    expect(state(f, 'bob').opacity).toBe(1);
    // A line's x shifts it from where it was drawn.
    expect(state(f, 'rod').x).toBe(480);
    const wide = applyBindings(square, settledFrame(square, ['A square.'], 0), { s: 400 }, 0);
    expect(state(wide, 'sq').w).toBe(900);
  });
  test('the tutor moves a slider while it speaks; whoever moved it last wins, and a replay is the tutor again', () => {
    const conductor = new Conductor(directScene(square, ['A square of side five.']));
    const step = (progress: number, ms = 100) => conductor.update(ms, { cue: 0, progress, playing: true, paused: false });
    step(0.4);
    expect(conductor.frame().controls.s).toBe(2);
    step(0.5, 0);
    for (let i = 0; i < 5; i++) step(0.55, 100);
    const moving = conductor.frame();
    expect(moving.controls.s).toBeCloseTo(3.5, 5);
    expect(moving.driven).toEqual(['s']);
    for (let i = 0; i < 6; i++) step(0.9, 100);
    const tutor = conductor.frame();
    expect(tutor.controls.s).toBe(5);
    expect(tutor.driven).toEqual([]);
    const mine = conductor.stamp();
    expect(mine).toBeGreaterThan(tutor.controlSeq.s);
    // Replay: the tutor sets it again, later than the student's change.
    step(0, 100);
    expect(conductor.frame().controlSeq.s).toBeUndefined();
    step(0.6, 100);
    expect(conductor.frame().controlSeq.s).toBeGreaterThan(mine);
  });
});

describe('carried over from the previous board', () => {
  test('an object that stays glides from where it stood, already drawn', () => {
    const s = scene({ objects: [{ id: 'sun', kind: 'circle', label: 'Sun', x: 200, y: 225, r: 40 }, { id: 'moon', kind: 'dot', label: 'Moon', x: 600, y: 225 }] });
    const carry = new Map([['sun', { kind: 'circle' as const, x: 450, y: 225, r: 60, rotation: 0 }]]);
    const conductor = new Conductor(directScene(s, ['Now the Moon.'], carry));
    conductor.update(0, { cue: 0, progress: 0, playing: true, paused: false });
    expect(state(conductor.frame(), 'sun')).toMatchObject({ visible: true, enter: 1, x: 450, r: 60 });
    for (let i = 0; i < 7; i++) conductor.update(50, { cue: 0, progress: 0, playing: true, paused: false });
    const mid = state(conductor.frame(), 'sun');
    expect(mid.x).toBeCloseTo(325, 0);
    expect(mid.r).toBeCloseTo(50, 0);
    for (let i = 0; i < 8; i++) conductor.update(50, { cue: 0, progress: 0, playing: true, paused: false });
    expect(state(conductor.frame(), 'sun')).toMatchObject({ x: 200, r: 40 });
  });
});

test('motion curves start at 0 and end at 1; spring overshoots; paths split by length', () => {
  for (const kind of ['smooth', 'spring', 'steady'] as const) expect([eased(kind, 0), eased(kind, 1)]).toEqual([0, 1]);
  expect(eased('steady', 0.3)).toBe(0.3);
  expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map((t) => eased('spring', t)))).toBeGreaterThan(1);
  expect(along([[0, 0], [10, 0], [10, 30]], 0.5)).toEqual([10, 10]);
  expect(portion([[0, 0], [10, 0], [10, 30]], 0.5)).toEqual([[0, 0], [10, 0], [10, 10]]);
});

test('a board first seen while the lesson is paused shows what had been said, settled; resuming performs on', () => {
  const conductor = new Conductor(directScene(orbit, sentences));
  conductor.update(16, { cue: 1, playing: false, paused: true });
  const opened = conductor.frame();
  expect(picture(opened)).toEqual(picture(settledFrame(orbit, sentences, 1)));
  expect(opened.animating).toBe(false);
  // Resume from the middle of that sentence: what comes after is performed again.
  conductor.update(16, { cue: 1, progress: 0.2, playing: true, paused: false });
  expect(state(conductor.frame(), 'earth').x).toBe(750);
  expect(state(conductor.frame(), 'sun').highlighted).toBe(true);
});
