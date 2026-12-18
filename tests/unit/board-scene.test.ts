// The scene board: validated objects and timed actions, and the picture at any moment of narration.
import { describe, expect, test } from 'vitest';
import { boardSceneSchema, type BoardScene } from '../../packages/protocol/src/board-scene';
import { responseSchema } from '../../packages/protocol/src/live-classroom';
import { along, sceneFrame } from '../../packages/scene/src/board-timeline';

const scene = (raw: unknown) => boardSceneSchema.parse(raw);
const orbit: BoardScene = scene({
  objects: [
    { id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, r: 40, tone: 'gold', fill: true },
    { id: 'path', kind: 'ellipse', label: 'Orbit', x: 450, y: 225, w: 600, h: 300, tone: 'ink' },
    { id: 'earth', kind: 'dot', label: 'Earth', x: 750, y: 225, tone: 'sky', cue: 1 },
    { id: 'year', kind: 'text', label: 'One year', text: 'One orbit = one year', x: 450, y: 420, cue: 2 },
  ],
  actions: [
    { do: 'show', target: 'year', cue: 2, at: 0.5 },
    { do: 'path', target: 'earth', cue: 1, at: 0, ms: 2000, points: [[750, 225], [450, 375], [150, 225]] },
    { do: 'highlight', target: 'sun', cue: 0, at: 1 },
    { do: 'camera', cue: 2, to: [450, 225], zoom: 2, ms: 1000 },
  ],
});
const state = (frame: ReturnType<typeof sceneFrame>, id: string) => frame.objects.find((o) => o.object.id === id)!;
const done = () => Infinity;

describe('scene format', () => {
  test('a valid scene parses with its defaults', () => {
    expect(orbit.objects[0]).toMatchObject({ tone: 'gold', fill: true, cue: 0 });
    expect(orbit.actions[0]).toMatchObject({ ms: 900 });
  });
  test.each([
    [{ objects: [{ id: 'a', kind: 'line', label: 'A', points: [[0, 0]] }] }, /two points/],
    [{ objects: [{ id: 'a', kind: 'circle', label: 'A' }] }, /needs r/],
    [{ objects: [{ id: 'a', kind: 'text', label: 'A' }] }, /need text/],
    [{ actions: [{ do: 'move', target: 'ghost', cue: 0, to: [1, 1] }] }, /unknown object/],
    [{ actions: [{ do: 'set', target: 'g', cue: 0, value: 3 }] }, /unknown control/],
    [{ objects: [{ id: 'a', kind: 'dot', label: 'A' }, { id: 'a', kind: 'dot', label: 'B' }] }, /unique/],
    [{ objects: [{ id: 'a', kind: 'dot', label: 'A', onclick: 'x' }] }, /Unrecognized/],
  ])('%j is refused', (raw, message) => {
    const r = boardSceneSchema.safeParse(raw);
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(message);
  });
  test('a reply may not animate a sentence it does not speak', () => {
    const reply = {
      action: 'demonstrate',
      cues: [{ say: 'Here is the Sun.' }],
      question: 'What moves?',
      verdict: 'unassessed',
      why: 'Start from the Sun.',
    };
    expect(responseSchema.safeParse({ ...reply, scene: orbit }).success).toBe(false);
    const two = { ...reply, cues: [...reply.cues, { say: 'Earth goes round.' }, { say: 'That is a year.' }] };
    expect(responseSchema.safeParse({ ...two, scene: orbit }).success).toBe(true);
    // Old replies, saved before scenes existed, still open.
    expect(responseSchema.safeParse(reply).success).toBe(true);
  });
});

describe('the picture at a moment of narration', () => {
  test('objects draw on with their sentence, and a reveal waits for its moment', () => {
    const first = sceneFrame(orbit, { cue: 0, progress: 0 }, done);
    expect(first.objects.filter((o) => o.visible).map((o) => o.object.id)).toEqual(['sun', 'path']);
    expect(state(first, 'sun').highlighted).toBe(false);
    expect(state(sceneFrame(orbit, { cue: 0, progress: 1 }, done), 'sun').highlighted).toBe(true);
    expect(state(sceneFrame(orbit, { cue: 2, progress: 0.4 }, done), 'year').visible).toBe(false);
    const shown = state(sceneFrame(orbit, { cue: 2, progress: 0.5 }, done), 'year');
    expect([shown.visible, shown.current]).toEqual([true, true]);
  });
  test('a body follows its path at a steady speed for its duration', () => {
    const start = sceneFrame(orbit, { cue: 1, progress: 0 }, () => 0);
    expect([state(start, 'earth').x, state(start, 'earth').y]).toEqual([750, 225]);
    expect(start.pending).toBe(true);
    const half = sceneFrame(orbit, { cue: 1, progress: 0.6 }, () => 1000);
    // Half the time is half the distance along the curve, which eases in and out.
    expect(state(half, 'earth').x).toBeCloseTo(450, 0);
    const end = sceneFrame(orbit, { cue: 1, progress: 1 }, () => 2500);
    expect([state(end, 'earth').x, state(end, 'earth').y]).toEqual([150, 225]);
  });
  test('reduced motion jumps to the end of every motion', () => {
    const f = sceneFrame(orbit, { cue: 2, progress: 1 }, () => 0, true);
    expect(state(f, 'earth').x).toBe(150);
    expect(f.camera.zoom).toBe(2);
    expect(f.pending).toBe(false);
  });
  test('the camera eases toward its target', () => {
    const f = sceneFrame(orbit, { cue: 2, progress: 0 }, (i) => (i === 3 ? 500 : Infinity));
    expect(f.camera.zoom).toBeCloseTo(1.5, 5);
  });
  test('a change grows from the value before it, and a control stays in range', () => {
    const s = scene({
      objects: [{ id: 'sq', kind: 'rect', label: 'Square', x: 100, y: 100, w: 50, h: 50 }],
      controls: [{ id: 'side', label: 'Side', min: 1, max: 10, value: 2 }],
      actions: [
        { do: 'change', target: 'sq', property: 'w', value: 150, cue: 0, ms: 1000 },
        { do: 'set', target: 'side', value: 99, cue: 0, ms: 0 },
      ],
    });
    const f = sceneFrame(s, { cue: 0, progress: 0 }, () => 500);
    expect(state(f, 'sq').w).toBe(100);
    expect(f.controls.side).toBe(10);
    expect(f.controlActions.side).toBe(1);
  });
  test('along() splits unequal segments by length', () => {
    expect(along([[0, 0], [10, 0], [10, 30]], 0.5)).toEqual([10, 10]);
  });
});

describe('scenes in the lesson history', () => {
  test('only recent turns keep their scene, and the lesson still saves', async () => {
    const { lessonSchema } = await import('../../packages/protocol/src/classroom');
    const { asPlan, commit, emptyTutor, KEPT_SCENES } = await import('../../packages/teacher/src/live/reducer');
    const { newLesson } = await import('../../apps/web/src/classroom/lessons');
    const outline = {
      title: 'Orbits',
      subject: 'Science',
      reason: 'Start from the Sun.',
      goals: ['A year', 'A day', 'Seasons'].map((title) => ({
        title,
        objective: 'Explain ' + title,
        evidence: 'Describe it.',
        kind: 'open' as const,
        value: 1,
        minutes: 3,
      })),
    };
    let lesson = { ...newLesson(asPlan(outline), 'open', 'Orbits', undefined, 'live'), tutor: emptyTutor() };
    const reply = responseSchema.parse({
      action: 'demonstrate',
      cues: [{ say: 'Here is the Sun.' }, { say: 'Earth goes round.' }],
      question: 'What moves?',
      verdict: 'unassessed',
      why: 'Start from the Sun.',
      scene: { objects: orbit.objects.filter((o) => o.cue < 2), actions: [] },
    });
    for (let i = 0; i < KEPT_SCENES + 3; i++)
      lesson = { ...commit(lesson, { kind: 'continue', text: '', method: 'typed' }, reply) } as typeof lesson;
    const log = lesson.tutor!.log;
    expect(log.filter((e) => e.reply.scene).length).toBe(KEPT_SCENES);
    expect(log.at(-1)!.reply.scene).toBeDefined();
    expect(log[0].reply.cues).toEqual(reply.cues);
    expect(lessonSchema.safeParse(lesson).success).toBe(true);
  });
});
