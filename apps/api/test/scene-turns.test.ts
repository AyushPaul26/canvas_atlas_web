// Teaching turns for a classroom that shows scenes: the scene instructions and the strict turn format go with them, a
// strict reply's nulls and a faulty scene are repaired, and a refused format falls back to plain JSON.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { generateLesson } from '../src/providers.ts';
import { turnSchema } from '../src/teaching/turn-format.ts';
import { aiRequest } from '../../../packages/protocol/src/classroom.ts';

const goal = {
  title: 'A year',
  objective: 'Explain a year as one orbit',
  evidence: 'Says what one orbit takes',
  kind: 'open' as const,
  value: 1,
  minutes: 3,
};
const command = () => ({
  lesson: randomUUID(),
  key: randomUUID(),
  revision: 0,
  step: 'goal-1',
  goal,
  event: { kind: 'start' as const, text: '', method: 'typed' as const },
  frame: { rows: 1, variable: 0, focus: '', helped: false, repairs: 0, success: false },
});
const nulls = { w: null, h: null, r: null, points: null, text: null, size: null, rotation: null, opacity: null };
const strictReply = {
  action: 'demonstrate',
  cues: [
    { say: 'Here is the Sun.', write: null, focus: null },
    { say: 'Earth goes round it once a year.', write: '1 orbit = 1 year', focus: null },
  ],
  marks: [],
  drawing: null,
  board: null,
  question: 'What does one orbit take?',
  why: 'A year is one orbit.',
  verdict: 'unassessed',
  assisted: false,
  scene: {
    objects: [
      { id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, tone: 'gold', fill: true, cue: 0, ...nulls, r: 40 },
      { id: 'earth', kind: 'dot', label: 'Earth', x: 700, y: 225, tone: 'sky', fill: false, cue: 5, ...nulls },
    ],
    actions: [
      { do: 'path', cue: 1, at: 0, target: 'earth', to: null, xyz: null, points: [[700, 225], [450, 375], [200, 225]], property: null, value: null, zoom: null, ms: 2000 },
      { do: 'move', cue: 0, at: 0, target: 'ghost', to: [1, 1], xyz: null, points: null, property: null, value: null, zoom: null, ms: 500 },
    ],
    controls: [],
    graph: null,
    physics: null,
    space: null,
    orbits: null,
  },
};

function serve(t: test.TestContext, replies: (() => Response)[]) {
  const bodies: Record<string, unknown>[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return replies.shift()!();
  });
  return bodies;
}
const stream = (value: unknown) => () =>
  new Response(
    'data: ' +
      JSON.stringify({ type: 'response.output_text.delta', delta: JSON.stringify(value) }) +
      '\n\ndata: {"type":"response.completed"}\n\n',
  );
const run = (context: string) =>
  generateLesson(
    aiRequest.parse({ task: 'turn', command: command(), prompt: 'Days and years', model: 'auto', context }),
    'token',
    new AbortController().signal,
    [{ id: 'fixture', image: false }],
  );

test('a scene classroom gets the scene instructions and a strict turn; nulls and faults are repaired', async (t) => {
  const bodies = serve(t, [stream(strictReply), stream({ ...strictReply, scene: null })]);
  const { reply } = (await run('{"richBoard":true,"topic":"Days and years"}')) as { reply: { scene?: { objects: { cue: number }[]; actions: { do: string }[] } } };
  const sent = bodies[0] as { instructions: string; text?: { format: { type: string; strict: boolean; schema: unknown } } };
  assert.match(sent.instructions, /SCENE BOARD/);
  assert.equal(sent.text?.format.type, 'json_schema');
  assert.equal(sent.text?.format.strict, true);
  assert.deepEqual(sent.text?.format.schema, turnSchema());
  // Earth's sentence (5) becomes the last one (1); the move toward an unknown target is dropped.
  assert.deepEqual(reply.scene?.objects.map((o) => o.cue), [0, 1]);
  assert.deepEqual(reply.scene?.actions.map((a) => a.do), ['path']);
  // A classroom without scenes is asked exactly as before.
  const plain = (await run('{"topic":"Days and years"}')) as { reply: { scene?: unknown } };
  const second = bodies[1] as { instructions: string; text?: unknown };
  assert.doesNotMatch(second.instructions, /SCENE BOARD/);
  assert.equal(second.text, undefined);
  assert.equal(plain.reply.scene, undefined);
});

test('a refused turn format falls back to plain JSON, once and for the rest of the session', async (t) => {
  const refused = () =>
    new Response(JSON.stringify({ error: { code: 'invalid_json_schema', param: 'text.format.schema', message: 'Invalid schema' } }), {
      status: 400,
    });
  const bodies = serve(t, [refused, stream(strictReply), stream(strictReply)]);
  const first = (await run('{"richBoard":true}')) as { reply: { scene?: unknown } };
  assert.ok(first.reply.scene);
  assert.equal(bodies.length, 2);
  assert.ok((bodies[0] as { text?: unknown }).text);
  assert.equal((bodies[1] as { text?: unknown }).text, undefined);
  assert.match((bodies[1] as { instructions: string }).instructions, /SCENE BOARD/);
  await run('{"richBoard":true}');
  assert.equal((bodies[2] as { text?: unknown }).text, undefined);
});

test('a used-up ChatGPT plan is told apart from a busy service, before and during an answer', async (t) => {
  const code = 'subscription_sharing_usage_limit_exceeded';
  serve(t, [
    () => Response.json({ error: { code } }, { status: 429 }),
    () => new Response('data: ' + JSON.stringify({ type: 'response.failed', response: { error: { code } } }) + '\n\n'),
    () => Response.json({ error: { code: 'rate_limit_exceeded' } }, { status: 429 }),
  ]);
  for (let i = 0; i < 2; i++)
    await assert.rejects(run('{}'), (e: { status: number; code?: string; message: string }) => e.status === 429 && e.code === 'plan-limit' && /credits/.test(e.message));
  // A busy moment does not send the student to their credits.
  await assert.rejects(run('{}'), (e: { status: number; code?: string }) => e.status === 429 && e.code === undefined);
});
