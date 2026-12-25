// The storyboard of the sixty second reel: everything the student reached is in it, on a board that can be performed.
import { expect, test } from 'vitest';
import { lessonSchema, type Lesson } from '../../packages/protocol/src/classroom';
import { boardSceneSchema, drawable } from '../../packages/protocol/src/board-scene';
import { responseSchema } from '../../packages/protocol/src/live-classroom';
import { modelControls } from '../../packages/protocol/src/visual-library';
import { studySchema } from '../../packages/protocol/src/study';
import { catalogue, newLesson } from '../../apps/web/src/classroom/lessons';
import { brief, FILM, makeFilm, momentAt, retime, wordCount } from '../../apps/web/src/classroom/study/film';
import { replyScene, roomOf, stepScene } from '../../apps/web/src/classroom/study/step-scene';
import { lessonStudy } from '../../apps/web/src/classroom/study/pack';

const reply = (says: string[], more: object = {}) =>
  responseSchema.parse({ action: 'explain', cues: says.map((say) => ({ say })), question: 'Why?', verdict: 'unassessed', why: 'To see it.', ...more });
const heart = { model: { name: 'heart' }, objects: [], actions: [{ do: 'highlight', target: 'valves', cue: 1 }], controls: modelControls('heart') };

/** A live lesson with `count` steps, each taught once; the first has a question of the student's own. */
function live(count: number): Lesson {
  const base = newLesson(catalogue[0].plan, 'sample', 'How does the heart work?');
  const steps = Array.from({ length: count }, (_, i) => ({ ...base.plan.steps[0], id: 'goal-' + i, title: 'Part ' + (i + 1), visual: 'concept' as const, goal: { title: 'Part ' + (i + 1), objective: 'Know it.', evidence: 'Says it.', kind: 'open' as const, value: 1, minutes: 3, visual: null } }));
  const said = reply(['The heart is a pump.', 'Its valves let blood go one way only.'], { scene: heart });
  const log = steps.flatMap((s, i) => [
    { step: s.id, event: { kind: 'start', text: '', method: 'typed' }, reply: said },
    ...(i ? [] : [{ step: s.id, event: { kind: 'ask', text: 'Why are there valves?', method: 'typed' }, reply: said }]),
  ]);
  return lessonSchema.parse({
    ...base,
    mode: 'live',
    plan: { ...base.plan, steps },
    tutor: {
      version: 2,
      revision: log.length,
      planVersion: 1,
      frames: Object.fromEntries(steps.map((s) => [s.id, { reply: said, draft: '', ask: '', focus: '', rows: 1, variable: 0, cue: 0, seconds: 0, helped: false, repairs: 0, independent: true, success: true, skipped: false, method: 'typed' }])),
      log: log.map((e, i) => ({ ...e, revision: i + 1, rows: 1, helped: false, focus: '', at: 0, seen: 2 })),
    },
  });
}

test.each([1, 2, 3, 4, 5, 6])('a lesson of %i steps is one film of exactly sixty seconds with every step in it', (count) => {
  const lesson = live(count),
    film = makeFilm(lesson, studySchema.parse(lessonStudy(lesson)));
  expect(film.shots[0].from).toBe(0);
  expect(film.shots.at(-1)!.to).toBe(FILM);
  film.shots.forEach((s, i) => {
    if (i) expect(s.from).toBeCloseTo(film.shots[i - 1].to, 6);
    expect(s.to - s.from).toBeGreaterThan(3);
    // Words stay inside their shot, in order, at a speed a voice can keep.
    s.lines.forEach((l, k) => {
      expect(l.from).toBeGreaterThanOrEqual(k ? s.lines[k - 1].to - 1e-6 : s.from);
      expect(l.to).toBeLessThanOrEqual(s.to + 1e-6);
      expect(l.text.length).toBeLessThanOrEqual(500);
      expect(wordCount(l.text) / (l.to - l.from)).toBeLessThan(4.2);
    });
  });
  expect(film.shots.filter((s) => s.kind === 'teach').map((s) => s.title)).toEqual(lesson.plan.steps.map((s) => s.goal!.title));
  expect(film.steps).toHaveLength(count);
  for (const s of film.shots.filter((x) => x.scene)) {
    expect(boardSceneSchema.safeParse(s.scene).success).toBe(true);
    expect(s.scene!.actions.every((a) => a.cue < s.lines.length)).toBe(true);
  }
  // Time to spare goes to what the student asked.
  expect(film.shots.some((s) => s.kind === 'asked' && s.title === 'Why are there valves?')).toBe(count < 6);
});

test('steps on the same model share one stage, and no two of them move it the same way', () => {
  const film = makeFilm(live(3), lessonStudy(live(3)));
  const shots = film.shots.filter((s) => s.scene);
  expect(new Set(shots.map((s) => s.stage)).size).toBe(1);
  const moves = shots.map((s) => s.scene!.actions.find((a) => a.do === 'set')?.target);
  expect(new Set(moves).size).toBeGreaterThan(1);
});

test('every sample lesson has something to show at each step', () => {
  for (const entry of catalogue) {
    const lesson = { ...newLesson(entry.plan, 'sample', entry.plan.title), done: true, index: entry.plan.steps.length - 1 };
    for (const step of lesson.plan.steps) {
      const scene = stepScene(step);
      expect(scene && drawable(scene), entry.plan.title + ' / ' + step.title).toBeTruthy();
      expect(boardSceneSchema.safeParse(scene).error).toBeUndefined();
    }
    expect(makeFilm(lesson, lessonStudy(lesson)).shots.filter((s) => s.kind === 'teach' && !s.scene)).toEqual([]);
  }
});

test('older drawings and diagrams move too', () => {
  const marks = [
    { id: 'sun', shape: 'box', label: 'Sun', row: 0, column: 0, cue: 0 },
    { id: 'leaf', shape: 'circle', label: 'Leaf', row: 0, column: 2, cue: 1, from: 'sun' },
  ];
  const scene = replyScene(reply(['The sun shines.', 'The leaf eats.'], { marks }))!;
  expect(boardSceneSchema.safeParse(scene).error).toBeUndefined();
  expect(scene.objects.map((o) => o.kind)).toEqual(['rect', 'text', 'arrow', 'ellipse', 'text']);
  expect(replyScene(reply(['Only words.']))).toBeUndefined();
  // The camera frames the drawing itself, not the empty corner its lines are measured from.
  const [left, , right] = roomOf(stepScene({ ...catalogue[0].plan.steps[0], goal: undefined, visual: 'tiles', n: 5 })!)!;
  expect(left).toBeGreaterThan(200);
  expect(right).toBeLessThan(700);
});

test('sentences are shortened where a clause ends, and moments move to the line that replaces theirs', () => {
  expect(brief('Heat lifts water.', 5)).toBe('Heat lifts water.');
  expect(brief('Water rises as vapour, cools into a cloud, and falls as rain on the hills far away.', 9)).toBe('Water rises as vapour, cools into a cloud.');
  // The end of an opening clause is not the end of a thought, and "open and shut" is never cut to "open".
  expect(brief('When you push the box on the rough table, the bumps resist, so it slows down.', 13)).toBe('When you push the box on the rough table, the bumps resist.');
  expect(brief('Valves act like doors that open and shut as the heart squeezes hard.', 9)).toContain('open and shut');
  const scene = boardSceneSchema.parse({ ...heart, actions: [0, 1, 2, 3].map((cue) => ({ do: 'highlight', target: 'valves', cue })) });
  expect(retime(scene, 4, 2).actions.map((a) => a.cue)).toEqual([0, 0, 1, 1]);
  expect(retime(scene, 4, 1).actions.every((a) => a.cue === 0)).toBe(true);
});

test('any moment of the film has its shot and line', () => {
  const film = makeFilm(live(4), lessonStudy(live(4)));
  expect(momentAt(film, 0)).toMatchObject({ index: 0, line: 0 });
  expect(momentAt(film, FILM).index).toBe(film.shots.length - 1);
  const s = film.shots[2];
  expect(momentAt(film, s.from).index).toBe(2);
});
