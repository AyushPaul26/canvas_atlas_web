// The director: the plan for a scene. Entrances follow the words that name things, keep a breath between them, and
// nothing acts on an object before it is drawn.
import { describe, expect, test } from 'vitest';
import { boardSceneSchema } from '../../packages/protocol/src/board-scene';
import { directScene, spokenAt, type Beat } from '../../packages/scene/src/board-director';

const scene = (raw: unknown) => boardSceneSchema.parse(raw);
const entering = (beats: Beat[], id: string) =>
  beats.find((b) => b.kind === 'enter' && b.id === id) as Extract<Beat, { kind: 'enter' }>;
const acting = (beats: Beat[], index: number) => beats.find((b) => b.kind === 'action' && b.index === index)!;

describe('where a name is spoken', () => {
  test.each([
    ['Here is the Sun, and Earth on its path.', 'Sun', 12 / 39],
    ['Here is the Sun, and Earth on its path.', 'Earth', 21 / 39],
    ['The top edge has six tiles.', 'Top edge · 6 across', 4 / 27],
    ['Sunlight warms the water.', 'Sun', 0],
    ['It unsung moves.', 'Sun', undefined],
    ['Nothing here.', 'Mars', undefined],
  ])('"%s" names "%s"', (sentence, name, at) => {
    const found = spokenAt(sentence, name);
    if (at === undefined) expect(found).toBeUndefined();
    else expect(found).toBeCloseTo(at, 5);
  });
});

describe('entrances', () => {
  const water = scene({
    objects: [
      { id: 'cloud', kind: 'ellipse', label: 'Cloud', x: 300, y: 90, w: 180, h: 70 },
      { id: 'sea', kind: 'rect', label: 'Sea', x: 60, y: 360, w: 520, h: 60, fill: true },
      { id: 'sun', kind: 'circle', label: 'Sun', x: 520, y: 80, r: 34, tone: 'gold' },
      { id: 'note', kind: 'text', label: 'Evaporation', text: 'Evaporation', x: 740, y: 200, cue: 1 },
      { id: 'drop', kind: 'dot', label: 'Drop', x: 320, y: 350, cue: 1 },
    ],
  });
  const sentences = ['The Sun warms the sea, and a cloud forms above.', 'A drop rises: this is evaporation.'];
  const plan = directScene(water, sentences);

  test('objects enter in the order they are named, just before their word, whatever order they were written in', () => {
    const [sun, sea, cloud] = ['sun', 'sea', 'cloud'].map((id) => entering(plan.beats, id));
    expect(sun.at).toBeLessThan(sea.at);
    expect(sea.at).toBeLessThan(cloud.at);
    expect(cloud.at).toBeCloseTo(spokenAt(sentences[0], 'Cloud')! - 0.05, 5);
    // The second sentence's objects wait for it.
    expect(entering(plan.beats, 'drop').cue).toBe(1);
    expect(entering(plan.beats, 'note').at).toBeGreaterThan(entering(plan.beats, 'drop').at);
  });
  test('each kind arrives in its own way, and bigger drawings take longer', () => {
    expect(entering(plan.beats, 'drop')).toMatchObject({ style: 'pop', ease: 'spring' });
    expect(entering(plan.beats, 'note').style).toBe('write');
    expect(entering(plan.beats, 'sea').style).toBe('draw');
    expect(entering(plan.beats, 'sea').ms).toBeGreaterThan(entering(plan.beats, 'sun').ms);
  });
  test('unnamed objects are spread through the sentence with a breath between them, and none at the very start', () => {
    const many = scene({
      objects: Array.from({ length: 8 }, (_, i) => ({ id: 'p' + i, kind: 'dot', label: 'Point ' + i, x: 60 + i * 60, y: 200 })),
    });
    const at = directScene(many, ['Look at these.']).beats.filter((b) => b.kind === 'enter').map((b) => b.at);
    expect(at[0]).toBeGreaterThan(0);
    expect(at.at(-1)!).toBeLessThanOrEqual(0.9 + 1e-9);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(0.03);
  });
  test('an object whose first action is show enters with that action, not with its sentence', () => {
    const s = scene({
      objects: [
        { id: 'a', kind: 'dot', label: 'A', x: 100, y: 100 },
        { id: 'answer', kind: 'equation', label: 'Answer', text: 'x = 5', x: 700, y: 200 },
      ],
      actions: [{ do: 'show', target: 'answer', cue: 0, at: 0.8 }],
    });
    const plan = directScene(s, ['Here is A, and then the answer.']);
    expect(plan.beats.some((b) => b.kind === 'enter' && b.id === 'answer')).toBe(false);
    expect(acting(plan.beats, 0)).toMatchObject({ at: 0.8, ms: 520 });
  });
});

describe('actions', () => {
  const s = scene({
    objects: [
      { id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, r: 40 },
      { id: 'earth', kind: 'dot', label: 'Earth', x: 750, y: 225 },
      { id: 'box', kind: 'rect', label: 'Box', x: 100, y: 300, w: 60, h: 60 },
    ],
    actions: [
      { do: 'highlight', target: 'earth', cue: 0 },
      { do: 'highlight', target: 'sun', cue: 0, at: 0 },
      { do: 'path', target: 'earth', cue: 0, ms: 3000, points: [[750, 225], [450, 375], [150, 225], [450, 75], [750, 225]] },
      { do: 'path', target: 'earth', cue: 0, at: 0.9, ms: 800, points: [[750, 225], [700, 225]] },
      { do: 'change', target: 'box', property: 'w', value: 120, cue: 0, at: 0.5, ms: 5 },
      { do: 'move', target: 'box', to: [200, 300], cue: 0, at: 0.6, ease: 'spring', ms: 20000 },
    ],
  });
  const sentence = 'Here is the Sun, and Earth going round it in a box.';
  const plan = directScene(s, [sentence]);

  test('an untimed action follows the word that names its target', () => {
    expect(acting(plan.beats, 0).at).toBeGreaterThanOrEqual(spokenAt(sentence, 'Earth')! - 0.03 - 1e-9);
  });
  test('nothing acts on an object before it is drawn', () => {
    const sun = entering(plan.beats, 'sun');
    expect(acting(plan.beats, 1).at).toBeGreaterThan(sun.at);
    const earth = entering(plan.beats, 'earth');
    expect(acting(plan.beats, 2).at).toBeGreaterThan(earth.at);
  });
  test('motions get the easing that suits them, and sensible lengths', () => {
    expect(acting(plan.beats, 2).ease).toBe('steady'); // A closed path: an orbit.
    expect(acting(plan.beats, 3).ease).toBe('smooth');
    expect(acting(plan.beats, 4)).toMatchObject({ ease: 'spring', ms: 200 });
    expect(acting(plan.beats, 5)).toMatchObject({ ease: 'spring', ms: 12000 });
  });
});

describe("the board's own attention", () => {
  const two = {
    objects: [
      { id: 'a', kind: 'dot', label: 'A', x: 100, y: 100 },
      { id: 'b', kind: 'dot', label: 'B', x: 800, y: 400, cue: 1 },
    ],
  };
  test('leans toward what each sentence draws, then shows the whole board again', () => {
    const leans = directScene(scene(two), ['Here is A.', 'And B.']).beats.filter((b) => b.kind === 'lean');
    expect(leans.map((b) => b.cue)).toEqual([0, 1, 1]);
    expect(leans[0].kind === 'lean' && leans[0].to[0]).toBeLessThan(450);
    expect(leans[1].kind === 'lean' && leans[1].to[0]).toBeGreaterThan(450);
    expect(leans[2]).toMatchObject({ zoom: 1, to: [450, 225] });
  });
  test('stays out of the way of the tutor’s own camera, and of an experiment', () => {
    const directed = scene({ ...two, actions: [{ do: 'camera', cue: 0, to: [100, 100], zoom: 2 }] });
    expect(directScene(directed, ['Here is A.', 'And B.']).beats.some((b) => b.kind === 'lean')).toBe(false);
    const staged = scene({ ...two, orbits: { centre: { label: 'Sun' }, bodies: [{ id: 'e', label: 'Earth', distance: 2, period: 5 }] } });
    expect(directScene(staged, ['Here is A.', 'And B.']).beats.some((b) => b.kind === 'lean')).toBe(false);
  });
});

describe('between turns', () => {
  test('an object that was on the previous board stays and glides; a new one is drawn', () => {
    const s = scene({
      objects: [
        { id: 'sun', kind: 'circle', label: 'Sun', x: 200, y: 225, r: 40, cue: 1 },
        { id: 'moon', kind: 'dot', label: 'Moon', x: 600, y: 225 },
      ],
    });
    const carry = new Map([['sun', { kind: 'circle' as const, x: 450, y: 225, r: 40, rotation: 0 }]]);
    const plan = directScene(s, ['Now the Moon.', 'Beside the Sun.'], carry);
    expect(entering(plan.beats, 'sun')).toMatchObject({ cue: 0, at: 0, ms: 700, from: { x: 450 } });
    expect(entering(plan.beats, 'moon')).toMatchObject({ style: 'pop' });
    expect(entering(plan.beats, 'moon')).not.toHaveProperty('from');
    // A different kind of thing under the same name is drawn afresh.
    const other = new Map([['sun', { kind: 'rect' as const, x: 0, y: 0, rotation: 0 }]]);
    expect(entering(directScene(s, ['a', 'b'], other).beats, 'sun').style).toBe('draw');
  });
});

test('a scene that follows time keeps moving; one that follows only sliders does not', () => {
  const base = { controls: [{ id: 's', label: 'Side', min: 1, max: 5, value: 2 }] };
  const still = scene({ ...base, objects: [{ id: 'sq', kind: 'rect', label: 'Square', x: 100, y: 100, w: 80, h: 80, bind: { w: 's*40' } }] });
  const swinging = scene({ ...base, objects: [{ id: 'bob', kind: 'dot', label: 'Bob', x: 450, y: 300, bind: { x: '450 + s*40*sin(2*t)' } }] });
  const ticking = scene({ ...base, objects: [{ id: 'clock', kind: 'text', label: 'Time', text: 't = {t} s', x: 450, y: 60 }] });
  expect(directScene(still, ['A square.']).ambient).toBe(false);
  expect(directScene(swinging, ['A pendulum.']).ambient).toBe(true);
  expect(directScene(ticking, ['A clock.']).ambient).toBe(true);
});
