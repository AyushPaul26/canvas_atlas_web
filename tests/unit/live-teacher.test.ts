import { test, expect } from 'vitest';
import { lessonSchema } from '../../packages/protocol/src/classroom';
import { responseSchema, type Input } from '../../packages/protocol/src/live-classroom';
import {
  asPlan,
  boardChange,
  commit,
  decide,
  emptyTutor,
  frameFor,
  putFrame,
} from '../../packages/teacher/src/live/reducer';
import { guidedOutline, pairs, progress } from '../../packages/teacher/src/live/activities';
import { newLesson } from '../../apps/web/src/classroom/lessons';
const make = (n: number) => ({
  ...newLesson(asPlan(guidedOutline('square roots ' + n, [])), 'square', 'square roots'),
  tutor: emptyTutor(),
});
function turn(l: ReturnType<typeof make>, kind: Input['kind'], text = '') {
  const e: Input = { kind, text, method: 'typed' };
  const reply = decide(l.plan.steps[l.index].goal!, frameFor(l), e);
  const item = commit(l, e, reply);
  return { ...item, tutor: item.tutor! };
}
test.each([36, 64, 81])('adapts to reasoning about %d tiles and protects the original work', (n) => {
  const base = turn(make(n), 'start');
  const side = Math.sqrt(n);
  for (const r of pairs(n)) expect(Number.isInteger(n / r)).toBe(true);
  const bare = turn(base, 'answer', String(n / 2));
  expect(frameFor(bare).reply?.action).toBe('clarify');
  expect(bare.attempts).toEqual({});
  const repair = turn(bare, 'answer', n + ' ÷ 2 = ' + n / 2);
  expect(frameFor(repair).rows).toBe(n % 2 ? side : 2);
  const pair = pairs(n).at(-2)!;
  const next = putFrame(repair, { rows: pair, draft: 'unfinished', cue: 1, seconds: 2 });
  const paused = turn({ ...next, tutor: next.tutor! }, 'ask', 'Why not two rows?');
  const f = frameFor(paused);
  expect(f.aside?.action).toBe('demonstrate');
  expect(f).toMatchObject({ rows: pair, draft: 'unfinished', cue: 1, seconds: 2, reply: frameFor(repair).reply });
  expect(lessonSchema.parse(paused).tutor).toEqual(paused.tutor);
  const success = turn(base, 'answer', side + ' because ' + side + ' times ' + side + ' equals ' + n);
  expect(frameFor(success)).toMatchObject({ success: true, independent: true, repairs: 0 });
  expect(progress([repair], 'square')[0].independent).toBe(false);
});
test('garden transfer requires the unit and reasoning, clarification preserves independence and changes the next plan', () => {
  const l = turn({ ...make(36), index: 1 }, 'start');
  const help = turn(l, 'ask', 'What units?');
  expect(frameFor(help).helped).toBe(false);
  expect(frameFor(turn(l, 'answer', '7 m²')).success).toBe(false);
  expect(frameFor(turn(l, 'answer', '7 m')).success).toBe(false);
  const passed = turn(help, 'answer', '7 m by 7 m makes 49 m²');
  expect(frameFor(passed).independent).toBe(true);
  expect(guidedOutline('square roots', [lessonSchema.parse(passed)]).goals[0].kind).toBe('estimate');
  const hinted = turn(turn(l, 'hint'), 'answer', '7 m because 7 × 7 = 49');
  expect(frameFor(hinted).independent).toBe(false);
  expect(guidedOutline('square roots', [hinted]).goals[0].value).toBe(64);
});
test('never allows generated math verdicts to override an incompatible calculation', () => {
  const l = turn(make(36), 'start');
  const g = l.plan.steps[0].goal!;
  const f = frameFor(l);
  const reply = decide(
    g,
    f,
    { kind: 'answer', text: '18', method: 'typed' },
    { ...f.reply!, verdict: 'correct', action: 'advance' },
  );
  expect(reply.verdict).toBe('unclear');
});
test('a fresh drawing belongs to the interruption. Continuing commits one new turn without scoring the student', () => {
  const l = turn(make(36), 'start');
  const initial = putFrame(l, { draft: 'I think…', rows: 3 });
  const g = l.plan.steps[0].goal!;
  const e: Input = { kind: 'ask', text: 'Can you draw the difference?', method: 'voice' };
  const receipt = { requested: 'chosen', reported: 'chosen-revision' };
  const sketch = {
    id: 'two-rows',
    kind: 'box',
    points: [
      [100, 90],
      [500, 150],
    ],
    cue: 0,
    label: 'Two rows',
  };
  const reply = responseSchema.parse({ ...frameFor(l).reply, drawing: [sketch] });
  const interrupted = commit(initial, e, decide(g, frameFor(initial), e, reply), receipt);
  expect(frameFor(interrupted)).toMatchObject({ draft: 'I think…', rows: 3, aside: { drawing: [sketch] } });
  expect(lessonSchema.parse(interrupted).tutor!.log.at(-1)?.modelUse).toEqual(receipt);
  const next: Input = { kind: 'continue', text: 'Continue from this example', method: 'typed' };
  const response = decide(g, frameFor(interrupted), next, {
    ...reply,
    drawing: [],
    board: { rows: 6 },
    verdict: 'correct',
  });
  const followUp = commit(interrupted, next, response, { requested: 'different' });
  expect(frameFor(followUp)).toMatchObject({
    rows: 6,
    draft: 'I think…',
    success: false,
    reply: { verdict: 'unassessed' },
  });
  expect(frameFor(followUp).aside).toBeUndefined();
  expect(followUp.attempts).toEqual({});
  expect(followUp.tutor!.revision).toBe(3);
  expect(followUp.tutor!.log.at(-1)?.modelUse?.requested).toBe('different');
});
test('rejects impossible board requests and shapes outside the drawing vocabulary', () => {
  const l = turn(make(36), 'start');
  const g = l.plan.steps[0].goal!;
  const reply = frameFor(l).reply!;
  expect(boardChange(g, { ...reply, board: { rows: 5 } })).toBeUndefined();
  expect(boardChange({ ...g, kind: 'parabola' }, { ...reply, board: { variable: 10 } })).toBeUndefined();
  expect(boardChange({ ...g, kind: 'equation' }, { ...reply, board: { variable: 0 } })).toEqual({ variable: 0 });
  const shape = {
    id: 'edge',
    kind: 'line',
    points: [
      [0, 1],
      [800, 230],
    ],
    cue: 0,
    label: 'Length',
  };
  for (const invalid of [
    { kind: 'script' },
    {
      points: [
        [0, 1],
        [920, 230],
      ],
    },
    { points: [[0, 1]] },
    { cue: 4 },
    { href: 'any' },
  ]) {
    expect(responseSchema.safeParse({ ...reply, drawing: [{ ...shape, ...invalid }] }).success).toBe(false);
  }
  expect(responseSchema.safeParse({ ...reply, drawing: [shape, shape] }).success).toBe(false);
});
