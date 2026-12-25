import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { turnQueue } from '../src/teaching/session.ts';
import { generateLesson } from '../src/providers.ts';
import { aiRequest } from '../../../packages/protocol/src/classroom.ts';
import { responseSchema, outlineSchema } from '../../../packages/protocol/src/live-classroom.ts';
import { activity, guidedOutline, initialFrame } from '../../../packages/teacher/src/live/activities.ts';
const outline = guidedOutline('square roots', []);
const goal = outline.goals[0],
  frame = initialFrame(goal);
const event = { kind: 'answer' as const, text: '36 ÷ 2 = 18', method: 'ink' as const };
const feedback = activity(goal, frame, event);
const command = () => ({
  lesson: randomUUID(),
  key: randomUUID(),
  revision: 0,
  step: 'goal-1',
  goal,
  event,
  frame: { rows: 6, variable: 0, focus: 'Top edge', helped: false, repairs: 0, success: false },
});

test('Outlines never contain scripts. A grading turn uses confirmed work and corrects a bad numerical verdict.', async (t) => {
  const ctl = new AbortController();
  const requests: unknown[] = [];
  let output: unknown = outline;
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    requests.push(JSON.parse(body.input[0].content[0].text));
    return new Response(
      'data: ' +
        JSON.stringify({ type: 'response.output_text.delta', delta: JSON.stringify(output) }) +
        '\n\ndata: {"type":"response.completed"}\n\n',
    );
  });
  const run = (task: string) =>
    generateLesson(
      aiRequest.parse({
        task,
        command: task === 'turn' ? command() : undefined,
        prompt: 'Square roots',
        model: 'auto',
        context: 'Class 8',
      }),
      'example',
      ctl.signal,
      [{ id: 'fixture', image: true }],
    );
  // The subject is worked out from the topic; steps with their own practice board get no extra visual.
  assert.deepEqual(await run('outline'), { outline: { ...outline, area: 'maths' }, modelUse: { requested: 'fixture', reported: undefined } });
  // Audit A7: model text that mentions "[DONE]" is content, not the end-of-stream marker.
  output = { ...outline, reason: 'Each goal is marked [DONE] once you show it.' };
  assert.equal((await run('outline')).outline?.reason, 'Each goal is marked [DONE] once you show it.');
  output = outline;
  assert.equal(outlineSchema.safeParse({ ...outline, steps: [] }).success, false);
  output = { ...feedback, verdict: 'correct', action: 'advance' };
  assert.deepEqual(await run('turn'), {
    reply: feedback,
    modelUse: { requested: 'fixture', reported: undefined },
  });
  assert.match(JSON.stringify(requests.at(-1)), /36 ÷ 2 = 18/);
  output = { ...feedback, script: 'unsupported' };
  await assert.rejects(run('turn'), /invalid teaching action/);
  const mark = { id: 'source', row: 0, column: 0, shape: 'circle', cue: 0, label: 'Heat' };
  for (const marks of [
    [mark, mark],
    [{ ...mark, from: 'missing' }],
    [{ ...mark, shape: 'html' }],
    [{ ...mark, cue: 3 }],
  ]) {
    assert.equal(responseSchema.safeParse({ ...feedback, marks }).success, false);
  }
});
test('Deduplicate concurrent and replayed commands, reject stale or changed work and isolate owners', async () => {
  const queue = turnQueue(),
    c = command(),
    ctl = new AbortController();
  let calls = 0;
  const run = (owner: string, cmd = c) =>
    queue(owner, { command: cmd }, ctl.signal, async () => {
      calls++;
      return { reply: feedback };
    });
  const [a, b] = await Promise.all([run('one'), run('one')]);
  assert.deepEqual(a, b);
  assert.deepEqual(await run('one'), a);
  assert.equal(calls, 1);
  const saved = await queue.replay('one', c.lesson, 0, c.key);
  assert.equal(saved?.revision, 1);
  assert.deepEqual(saved?.event, c.event);
  assert.equal(await queue.replay('two', c.lesson, 0, c.key), undefined);
  assert.equal(await queue.replay('one', c.lesson, 1, c.key), undefined);
  assert.equal(calls, 1);
  await assert.rejects(run('one', { ...c, step: 'another' }), /changed/);
  await assert.rejects(run('one', { ...c, key: randomUUID() }), /changed/);
  await run('two');
  await run('one', { ...c, revision: 1, key: randomUUID() });
  assert.equal(calls, 3);
});
test('An interrupted model response cannot advance a classroom', async () => {
  const queue = turnQueue(),
    c = command(),
    ctl = new AbortController();
  await assert.rejects(
    queue('one', { command: c }, ctl.signal, async () => {
      ctl.abort();
      return { reply: feedback };
    }),
  );
  const result = await queue(
    'one',
    { command: { ...c, key: randomUUID() } },
    new AbortController().signal,
    async () => ({ reply: feedback }),
  );
  assert.equal((result as { revision: number }).revision, 1);
});
