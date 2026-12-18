// Form-only repair of a tutor's scene: keep what is valid, drop what is not, never invent.
import { describe, expect, test } from 'vitest';
import { dropNulls, repairReply, repairScene } from '../../packages/teacher/src/live/scene-repair';
import { responseSchema } from '../../packages/protocol/src/live-classroom';

const reply = (scene: unknown) => ({
  action: 'demonstrate',
  cues: [{ say: 'Here is the Sun.' }, { say: 'Earth goes round it.' }],
  question: 'What moves?',
  verdict: 'unassessed',
  why: 'Start from the Sun.',
  marks: [],
  scene,
});
const sun = { id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, r: 40 };
const earth = { id: 'earth', kind: 'dot', label: 'Earth', x: 700, y: 225, cue: 1 };

describe('repairing a scene', () => {
  test('a sentence past the last becomes the last, and the reply then validates', () => {
    const fixed = repairReply(reply({ objects: [sun, { ...earth, cue: 3 }], actions: [{ do: 'highlight', target: 'sun', cue: 7 }] }));
    const parsed = responseSchema.parse(fixed);
    expect(parsed.scene!.objects[1].cue).toBe(1);
    expect(parsed.scene!.actions[0].cue).toBe(1);
  });
  test('invalid objects and the actions that point at them are dropped; the rest stays', () => {
    const scene = repairScene(
      {
        objects: [sun, { id: 'bad', kind: 'line', label: 'Broken', points: [[0, 0]] }, earth, { ...sun, label: 'Again' }],
        actions: [
          { do: 'move', target: 'bad', to: [1, 1], cue: 0 },
          { do: 'path', target: 'earth', points: [[700, 225], [450, 375]], cue: 1 },
          { do: 'explode', target: 'sun', cue: 0 },
        ],
      },
      2,
    );
    expect(scene!.objects).toEqual([sun, earth]);
    expect((scene!.actions as { do: string }[]).map((a) => a.do)).toEqual(['path']);
  });
  test('an experiment that fails its own check goes, and the drawing stays', () => {
    const scene = repairScene(
      {
        objects: [sun],
        controls: [{ id: 'g', label: 'Gravity', min: 0, max: 80, value: 10 }],
        physics: {
          bodies: [{ id: 'ball', shape: 'circle', x: 1, y: 1, radius: 0.3 }],
          bindings: [{ controlId: 'g', target: 'gravityY' }],
        },
        actions: [{ do: 'set', target: 'g', value: 5, cue: 0 }, { do: 'highlight', target: 'sun', cue: 0 }],
      },
      1,
    );
    // Gravity may not exceed 50, so the experiment cannot run; its slider means nothing without it.
    expect(scene!.physics).toBeUndefined();
    expect(scene!.controls).toEqual([]);
    expect((scene!.actions as { do: string }[]).map((a) => a.do)).toEqual(['highlight']);
  });
  test('only the first valid experiment is kept', () => {
    const scene = repairScene(
      {
        graph: { left: -1, right: 1, bottom: -1, top: 1, plots: [{ id: 'p', y: 'x' }] },
        orbits: { centre: { label: 'Sun' }, bodies: [{ id: 'e', label: 'Earth', distance: 1, period: 5 }] },
      },
      1,
    );
    expect(Object.keys(scene!)).toContain('graph');
    expect(Object.keys(scene!)).not.toContain('orbits');
  });
  test('with nothing drawable left, the scene goes and the reply keeps its drawing', () => {
    const drawing = [{ id: 'sun', kind: 'ellipse', points: [[400, 175], [500, 275]], label: 'Sun', tone: 'gold', cue: 0 }];
    const fixed = repairReply({ ...reply({ objects: [{ id: 'x', kind: 'teapot', label: 'x' }] }), drawing }) as Record<string, unknown>;
    expect(fixed.scene).toBeUndefined();
    expect(responseSchema.parse(fixed).drawing).toHaveLength(1);
  });
  test('nulls from strict output are absent fields', () => {
    expect(dropNulls({ a: 1, b: null, c: [{ d: null, e: 2 }], f: { g: null } })).toEqual({ a: 1, c: [{ e: 2 }], f: {} });
    const strictReply = dropNulls(
      reply({ objects: [{ ...sun, w: null, h: null, points: null, text: null, size: null, rotation: null, opacity: null }], actions: [], controls: [], graph: null, physics: null, space: null, orbits: null }),
    );
    expect(responseSchema.safeParse(repairReply(strictReply)).success).toBe(true);
  });
});
