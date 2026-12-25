import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import type { Pool } from 'pg';
import { makeDemoApp } from '../src/demo/app.ts';
import { demoClasses } from '../src/demo/classes.ts';
import { fileStores, pgStores, type ClassStores } from '../src/memory/store.ts';
import { fakeMemory } from './fake-memory.ts';

const origin = 'https://atlas-demo.example';
const goal = { kind: 'fraction', value: 1, title: 'Fractions', objective: 'Add.', evidence: 'Explain.', minutes: 3 };

async function demo(stores: ClassStores, dailyWrites = 600, secret = randomBytes(32)) {
  const fake = fakeMemory();
  const classes = demoClasses(fake.backend, stores, secret, {
    cookiePrefix: '__Host-atlas-',
    secure: true,
    limits: { students: 2, attemptsPerDay: 3 },
    maxClasses: 50,
    perAddressHourly: 5,
    idleDays: 14,
  });
  const app = await makeDemoApp({ origin, classes, secret, dailyWrites });
  // A visitor: a browser that keeps its cookies.
  const visitor = () => {
    const jar = new Map<string, string>();
    const send = async (method: 'GET' | 'POST', url: string, payload?: object) => {
      const r = await app.inject({
        method,
        url,
        payload,
        headers: {
          origin,
          'x-atlas': 'classroom',
          cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
        },
      });
      for (const c of [r.headers['set-cookie'] ?? []].flat()) {
        const [pair] = String(c).split(';');
        const [k, v] = pair.split('=');
        if (v) jar.set(k, v);
        else jar.delete(k);
      }
      return r;
    };
    return {
      jar,
      get: (url: string) => send('GET', url),
      post: (url: string, body: object) => send('POST', url, body),
    };
  };
  return { app, fake, classes, visitor };
}

test('live voice connections require the classroom origin and isolate visitor keys', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-speech-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { app } = await demo(await fileStores(dir));
  t.after(() => app.close());
  const tab = randomUUID();
  const post = (path: string, payload: object, token: string = tab, from = origin) =>
    app.inject({
      method: 'POST', url: '/api/speech/' + path, payload,
      headers: { origin: from, 'x-atlas': 'classroom', 'x-atlas-voice': token },
    });
  const key = 'test-only-key';
  const input = { provider: 'elevenlabs', key };
  assert.equal((await post('connections', input, tab, 'https://other.example')).statusCode, 403);
  assert.equal((await post('connections', input, 'demo')).statusCode, 403);
  const saved = await post('connections', input);
  assert.deepEqual(saved.json(), { keys: ['elevenlabs'] });
  assert.match(saved.headers['cache-control'] as string, /no-store/);
  assert.equal((await post('eleven-voices', {}, randomUUID())).statusCode, 403);
  assert.deepEqual((await post('connections', { provider: 'gnani', key }, randomUUID())).json(), { keys: ['gnani'] });
  assert.deepEqual((await post('connections', { provider: 'gnani', key: '' })).json(), { keys: ['elevenlabs'] });
  assert.equal((await post('clear', {})).statusCode, 200);
  assert.equal((await post('eleven-voices', {})).statusCode, 403);
});

test('every visitor gets a class of their own, and cookies cannot cross classes', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-demo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { app, fake, visitor } = await demo(await fileStores(dir));
  t.after(() => app.close());

  assert.deepEqual((await app.inject('/api/capabilities')).json(), {
    login: false,
    local: false,
    demo: true,
    account: null,
  });
  assert.equal((await app.inject('/api/ai')).statusCode, 404);

  const a = visitor(),
    b = visitor();
  const classA = (await a.get('/api/class')).json();
  assert.equal(classA.enabled, true);
  assert.match([...a.jar.keys()].join(), /__Host-atlas-class/);
  const riya = (await a.post('/api/class/students', { name: 'Riya (test)' })).json();
  await a.post('/api/class/select', { id: riya.id });
  assert.equal(
    (await a.post('/api/memory/attempt', { goal, answer: '2/5' })).json().misconception.id,
    'fractions.add-denominators',
  );

  // Another visitor sees an empty class of their own.
  assert.deepEqual((await b.get('/api/class')).json().students, []);
  assert.equal((await b.post('/api/class/select', { id: riya.id })).statusCode, 404);
  // Visitor A's student cookie carried into visitor B's class reaches nothing.
  b.jar.set('__Host-atlas-student', a.jar.get('__Host-atlas-student')!);
  assert.equal((await b.post('/api/memory/session', { topic: 'fractions' })).json().code, 'no-student');
  // A forged class cookie gets a new, empty class instead of someone else's.
  const forged = visitor();
  forged.jar.set('__Host-atlas-class', a.jar.get('__Host-atlas-class')!.split('.')[0] + '.forged');
  assert.deepEqual((await forged.get('/api/class')).json().students, []);

  // Changes only come from the demo's own pages.
  const cross = await app.inject({
    method: 'POST',
    url: '/api/class/students',
    payload: { name: 'X' },
    headers: { origin: 'https://evil.example', 'x-atlas': 'classroom' },
  });
  assert.equal(cross.statusCode, 403);
  assert.equal(fake.spaces.size, 1, 'only Riya has a memory space');
});

test('limits keep the free memory allowance safe', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-demo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { app, visitor } = await demo(await fileStores(dir), 5);
  t.after(() => app.close());
  const v = visitor();
  await v.get('/api/class');
  const s = (await v.post('/api/class/students', { name: 'One' })).json();
  await v.post('/api/class/students', { name: 'Two' });
  const third = await v.post('/api/class/students', { name: 'Three' });
  assert.deepEqual([third.statusCode, third.json().code], [429, 'limit']);
  await v.post('/api/class/select', { id: s.id });
  const answers = [];
  for (let i = 0; i < 4; i++) answers.push((await v.post('/api/memory/attempt', { goal, answer: '5/6' })).statusCode);
  // Two students and two answers used today's five writes (the refused third student counts too).
  assert.deepEqual(answers, [200, 200, 429, 429]);

  // One address cannot open classes without end.
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await visitor().get('/api/class')).statusCode);
  assert.deepEqual(codes, [200, 200, 200, 200, 429, 429]);
});

test('idle classes are erased, Geniffy spaces included, and classes persist in Postgres', async (t) => {
  const sql = await PGlite.create();
  t.after(() => sql.close());
  const stores = await pgStores(sql as unknown as Pool);
  const secret = randomBytes(32);
  const { app, fake, classes, visitor } = await demo(stores, 600, secret);
  t.after(() => app.close());
  const v = visitor();
  await v.get('/api/class');
  const s = (await v.post('/api/class/students', { name: 'Riya (test)' })).json();
  await v.post('/api/class/select', { id: s.id });
  await v.post('/api/memory/attempt', { goal, answer: '2/5' });
  assert.equal(await stores.count(), 1);
  // The host may restart at any time: a new server with the same secret and database finds the class.
  const restarted = await demo(stores, 600, secret);
  t.after(() => restarted.app.close());
  const again = restarted.visitor();
  for (const [k, value] of v.jar) again.jar.set(k, value);
  const back = (await again.get('/api/class')).json();
  assert.deepEqual([back.current?.name, back.common[0].open], ['Riya (test)', ['Riya (test)']]);

  // Another visitor's class stays; the one left alone for two weeks is erased with its Geniffy spaces.
  await visitor().get('/api/class');
  const first = v.jar.get('__Host-atlas-class')!.split('.')[0];
  await sql.query("update atlas_demo_class set touched = now() - interval '15 days' where id = $1", [first]);
  assert.equal(await classes.sweep(), 1);
  assert.equal(await stores.count(), 1);
  assert.deepEqual(fake.forgotten, ['student_' + s.id]);
});

test('file-stored idle classes are found by age', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-demo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const stores = await fileStores(dir);
  await stores.store('aaaaaaaaaaaa').save({ old: true });
  await stores.store('bbbbbbbbbbbb').save({ old: false });
  const past = new Date(Date.now() - 20 * 86400 * 1000);
  await utimes(join(dir, 'class-aaaaaaaaaaaa.json'), past, past);
  assert.deepEqual(await stores.idle(new Date(Date.now() - 14 * 86400 * 1000), 10), ['aaaaaaaaaaaa']);
  assert.equal(await stores.count(), 2);
});
