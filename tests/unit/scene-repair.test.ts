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

describe('objects that follow sliders', () => {
  const side = { id: 's', label: 'Side', min: 1, max: 10, value: 2 };
  const square = { id: 'sq', kind: 'rect', label: 'Square', x: 100, y: 100, w: 80, h: 80, bind: { w: 's*40', h: 's*40' } };
  const area = { id: 'area', kind: 'text', label: 'Area', text: 'Area = {s*s}', x: 700, y: 200 };
  test('a valid scene with bound objects, live text, flow, pulse, eases and trails is kept whole', () => {
    const scene = {
      objects: [square, area, { id: 'push', kind: 'arrow', label: 'Push', points: [[60, 300], [200, 300]], flow: true }],
      controls: [side],
      actions: [
        { do: 'pulse', target: 'sq', cue: 0 },
        { do: 'set', target: 's', value: 5, cue: 1, ms: 1500, ease: 'smooth' },
        { do: 'move', target: 'push', to: [100, 300], cue: 1, at: 0.5, ease: 'spring', trail: true },
      ],
    };
    const parsed = responseSchema.parse(repairReply(reply(scene)));
    expect(parsed.scene).toMatchObject({ objects: [{ bind: { w: 's*40' } }, { text: 'Area = {s*s}' }, { flow: true }], controls: [side] });
    expect(parsed.scene!.actions.map((a) => [a.do, a.at ?? null])).toEqual([['pulse', null], ['set', null], ['move', 0.5]]);
  });
  test('a bound property that names no slider is unbound; the object stays, still', () => {
    const fixed = repairScene({ objects: [{ ...square, bind: { w: 's*40', h: 'height*40' } }], controls: [side] }, 1)!;
    expect((fixed.objects as { bind?: object }[])[0].bind).toEqual({ w: 's*40' });
    expect(fixed.controls).toEqual([side]);
  });
  test('words that cannot be worked out are left off the board, and code is never run', () => {
    const fixed = repairScene(
      {
        objects: [sun, { ...area, text: 'Area = {alert(1)}' }, { ...square, id: 'evil', bind: { w: 'constructor.constructor("x")()' } }],
        controls: [side],
      },
      1,
    )!;
    expect((fixed.objects as { id: string }[]).map((o) => o.id)).toEqual(['sun', 'evil']);
    expect((fixed.objects as { bind?: object }[])[1].bind).toBeUndefined();
    // Nothing follows the slider any more, so it goes too.
    expect(fixed.controls).toEqual([]);
    expect(responseSchema.safeParse(reply(fixed)).success).toBe(true);
  });
  test('sliders are kept while an object follows them, with no experiment needed', () => {
    const fixed = repairScene({ objects: [square], controls: [side, { ...side, id: 'bad', min: 5, max: 1 }], actions: [{ do: 'set', target: 's', value: 4, cue: 0 }] }, 1)!;
    expect(fixed.controls).toEqual([side]);
    expect((fixed.actions as { do: string }[]).map((a) => a.do)).toEqual(['set']);
  });
  test('the validator refuses what the repair would have removed', () => {
    for (const objects of [[{ ...square, bind: { w: 'q*2' } }], [{ ...area, text: 'Area = {x}' }], [{ ...square, bind: { w: 's*40', colour: 's' } }]])
      expect(responseSchema.safeParse(reply({ objects, controls: [side] })).success).toBe(false);
  });
});
