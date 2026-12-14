import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { makeApp } from '../src/app.ts';
import { ClassMemory } from '../src/memory/classroom.ts';
import type { installation } from '../src/local-auth.ts';
import { fakeMemory } from './fake-memory.ts';

const origin = 'http://127.0.0.1:4187';
const host = '127.0.0.1:4187';
type Install = Awaited<ReturnType<typeof installation>>;
const install = (): Install => ({
  hostId: 'urn:uuid:206f2972-73a0-4acf-9842-c38012242983',
  async read() {
    return undefined;
  },
  async write() {},
});
const goal = { kind: 'fraction', value: 1, title: 'Fractions', objective: 'Add.', evidence: 'Explain.', minutes: 3 };

test('the student comes from a signed cookie, never from the request, and memory can be off', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-routes-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fake = fakeMemory();
  const memory = { class: await ClassMemory.open(fake.backend, dir), secret: randomBytes(32) };
  const app = await makeApp({ local: install(), env: { ATLAS_ORIGIN: origin }, serve: false, memory });
  t.after(() => app.close());
  const post = (url: string, payload: unknown, cookie = '', extra = {}) =>
    app.inject({
      method: 'POST',
      url,
      payload: payload as object,
      headers: { host, origin, 'x-atlas': 'classroom', cookie, ...extra },
    });

  assert.equal((await app.inject({ url: '/api/class', headers: { host } })).json().enabled, true);
  const riya = (await post('/api/class/students', { name: 'Riya (test)' })).json();
  assert.match(riya.id, /^[a-f0-9]{12}$/);
  assert.equal((await post('/api/class/students', { name: '<script>' })).statusCode, 400);
  assert.equal(
    (await post('/api/class/students', { name: 'Cross site' }, '', { origin: 'https://evil.example' })).statusCode,
    403,
  );

  // Without choosing a student there is no memory to read or write.
  assert.equal((await post('/api/memory/session', { topic: 'fractions' })).json().code, 'no-student');

  const chosen = await post('/api/class/select', { id: riya.id });
  const cookie = String(chosen.headers['set-cookie']).split(';')[0];
  assert.match(cookie, /^atlas-4187-student=[a-f0-9]{12}\.[\w-]+$/);

  const saved = await post('/api/memory/attempt', { goal, answer: '2/5 because I added the tops and bottoms' }, cookie);
  assert.equal(saved.json().misconception.id, 'fractions.add-denominators');
  const session = (await post('/api/memory/session', { topic: 'fractions' }, cookie)).json();
  assert.equal(session.student.name, 'Riya (test)');
  assert.equal(session.recall.answer, '2/5');

  // A forged or altered cookie reaches nobody's memory.
  const [, value] = cookie.split('=');
  const forged = 'atlas-4187-student=' + value.slice(0, -2) + 'xx';
  assert.equal((await post('/api/memory/session', { topic: 'fractions' }, forged)).json().code, 'no-student');
  const other = (await post('/api/class/students', { name: 'Arjun (test)' })).json();
  const swapped = 'atlas-4187-student=' + other.id + '.' + value.split('.')[1];
  assert.equal((await post('/api/memory/session', { topic: 'fractions' }, swapped)).json().code, 'no-student');

  const view = (await app.inject({ url: '/api/class', headers: { host, cookie } })).json();
  assert.equal(view.current.id, riya.id);
  assert.deepEqual(view.common[0].open, ['Riya (test)']);
  assert.match((await post('/api/class/remembers', { id: riya.id })).json().briefing, /adds the bottom numbers/);

  const gone = await post('/api/class/forget', { id: riya.id }, cookie);
  assert.equal(gone.statusCode, 200);
  assert.match(String(gone.headers['set-cookie']), /Max-Age=0/);
  assert.equal((await post('/api/memory/session', { topic: 'fractions' }, cookie)).json().code, 'no-student');
});

test('without a Geniffy key the classroom works and says how to turn memory on', async (t) => {
  const app = await makeApp({ local: install(), env: { ATLAS_ORIGIN: origin }, serve: false });
  t.after(() => app.close());
  const state = (await app.inject({ url: '/api/class', headers: { host } })).json();
  assert.equal(state.enabled, false);
  assert.match(state.reason, /GENIFFY_API_KEY/);
  const r = await app.inject({
    method: 'POST',
    url: '/api/class/students',
    payload: { name: 'Riya' },
    headers: { host, origin, 'x-atlas': 'classroom' },
  });
  assert.deepEqual([r.statusCode, r.json().code], [503, 'memory-off']);
  assert.equal((await app.inject({ url: '/api/capabilities', headers: { host } })).statusCode, 200);
});
