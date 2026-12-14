import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { turnQueue } from '../src/teaching/session.ts';
import type { Command } from '../../../packages/protocol/src/live-classroom.ts';

// Audit L1: a turn the browser cancelled could still commit on the server, leaving the browser one revision
// behind so that every later turn failed with 409 for 30 minutes.
const lesson = randomUUID();
const reply = { action: 'explain', cues: [{ say: 'Hello.' }], question: 'Ready?', why: 'Start.', verdict: 'unassessed' };
const command = (revision: number, key = randomUUID()) =>
  ({ key, lesson, revision, step: 'goal-1', event: { kind: 'start', text: '', method: 'typed' } }) as unknown as Command;
const input = (c: Command, context = 'cue 0') => ({ command: c, context });
const live = () => new AbortController().signal;

test('cancelled turns are forgotten, races report a code, and same-key retries ignore the changing context', async () => {
  const run = turnQueue();
  // Committed, then cancelled by the browser: the newest turn is rolled back, so revision 0 is accepted again.
  const first = command(0);
  assert.equal(((await run('owner', input(first), live(), async () => ({ reply }))) as { revision: number }).revision, 1);
  await assert.rejects(run('owner', input(command(0)), live(), async () => ({ reply })), { status: 409, code: 'revision' });
  run.abandon('owner', lesson, first.key);
  assert.equal(await run.replay('owner', lesson, 0, first.key), undefined);
  const second = command(0);
  assert.equal(((await run('owner', input(second), live(), async () => ({ reply }))) as { revision: number }).revision, 1);

  // A same-key retry whose context moved on gets the original response instead of 409.
  const again = await run('owner', input(second, 'cue 3'), live(), async () => assert.fail('must not generate twice'));
  assert.equal((again as { key: string }).key, second.key);

  // Still generating when cancelled: it never commits, and a send during it is told the server is busy.
  let finish: () => void = () => {};
  const slow = command(1);
  const pending = run('owner', input(slow), live(), () => new Promise((r) => (finish = () => r({ reply }))));
  await assert.rejects(run('owner', input(command(1)), live(), async () => ({ reply })), { status: 409, code: 'busy' });
  run.abandon('owner', lesson, slow.key);
  finish();
  await assert.rejects(pending, { status: 409, code: 'cancelled' });
  assert.equal(((await run('owner', input(command(1)), live(), async () => ({ reply }))) as { revision: number }).revision, 2);

  // Only the newest turn can be rolled back. Abandoning an older one changes nothing.
  run.abandon('owner', lesson, second.key);
  await assert.rejects(run('owner', input(command(1)), live(), async () => ({ reply })), { status: 409, code: 'revision' });
});
