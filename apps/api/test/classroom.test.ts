import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { makeApp } from '../src/app.ts';
import { createRepository, random, type Files } from '../src/repository.ts';
import { blank } from '../../web/src/classroom/store.ts';
import { catalogue, newLesson } from '../../web/src/classroom/lessons.ts';

test('a public server has no implicit identity, voice key or paid fallback', async () => {
  const app = await makeApp({ env: {}, serve: false });
  const caps = await app.inject({ url: '/api/capabilities' });
  assert.deepEqual(caps.json(), { account: null, login: false });
  assert.equal((await app.inject('/auth/openai')).statusCode, 503);
  assert.equal((await app.inject('/api/library')).statusCode, 401);
  await app.close();
});
test('PostgreSQL isolation, consent, snapshots, file removal and voice limits', async (t) => {
  const sql = await PGlite.create();
  t.after(async () => sql.close());
  await sql.exec(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
  const disk = new Map<string, string>();
  const files: Files = {
    write: async (k, v) => {
      disk.set(k, v);
    },
    read: async (k) => disk.get(k)!,
    remove: async (k) => {
      disk.delete(k);
    },
  };
  const repo = createRepository(sql, random(), files);
  const a = await repo.login('one', 'Ada'),
    b = await repo.login('two', 'Mae', 'fake-token', 100000);
  const app = await makeApp({ env: {}, repo, serve: false });
  t.after(async () => app.close());
  const post = async (handle: string, route: string, payload: unknown) =>
    app.inject({
      method: 'POST',
      url: '/api/' + route,
      headers: {
        cookie: 'atlas-session=' + handle,
        'x-atlas': 'classroom',
        origin: 'http://127.0.0.1:4190',
        'content-type': 'application/json',
      },
      payload: JSON.stringify(payload),
    });
  assert.equal((await post(a, 'ai', {})).statusCode, 403);
  assert.equal(
    (await app.inject({ method: 'POST', url: '/api/clear', headers: { cookie: 'atlas-session=' + a } }))
      .statusCode,
    403,
  );
  assert.equal((await post(a, 'connections', { provider: 'gnani', key: 'private-test-key' })).statusCode, 200);
  assert.equal(await repo.secret('one', 'gnani'), 'private-test-key');
  assert.equal(await repo.secret('two', 'gnani'), undefined);
  assert.doesNotMatch(JSON.stringify(await sql.query('select * from atlas.connections')), /private-test-key/);
  const library = blank();
  library.lessons.push(
    newLesson(catalogue[0].plan, 'roots', 'square roots', { name: 'class.txt', pages: ['private student text'] }),
  );
  const saved = await post(a, 'library', { library, version: 0 });
  assert.equal(saved.statusCode, 200, saved.body);
  assert.equal(saved.json().version, 1);
  assert.doesNotMatch([...disk.values()][0], /private student text/);
  assert.deepEqual((await repo.library('one')).library, library);
  assert.equal((await repo.library('two')).library, null);
  assert.equal((await post(a, 'library', { version: 0, library: blank() })).statusCode, 409);
  assert.equal((await post(b, 'library', { version: 0, library: blank() })).statusCode, 200);
  assert.deepEqual((await repo.library('one')).library, library);
  assert.equal((await post(a, 'clear', { version: 1 })).statusCode, 200);
  assert.equal(disk.size, 0);
  assert.deepEqual((await repo.library('two')).library, blank());
  assert.equal(await repo.consumeVoice('test-day', 49, 50), true);
  assert.equal(await repo.consumeVoice('test-day', 2, 50), false);
  const sample = { state: random(), nonce: random(), verifier: random() },
    handle = random();
  await repo.challenge(handle, sample);
  assert.deepEqual(await repo.consume(handle), sample);
  assert.equal(await repo.consume(handle), null);
  assert.equal((await post(b, 'logout', {})).statusCode, 200);
  assert.equal(await repo.session(b), null);
});

test('hosted identity and spending permission stay separate, including on revocation', async (t) => {
  const sql = await PGlite.create();
  t.after(async () => sql.close());
  await sql.exec(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
  const repo = createRepository(sql, random());
  const { providers } = await import('../src/providers.ts');
  const { ClientError } = await import('../src/repository.ts');
  const provider = {
    ...providers({}),
    configured: true,
    models: [{ id: 'synthetic', image: false }],
    async listModels() {
      return [{ id: 'synthetic', image: false, name: 'Synthetic' }];
    },
    authorize: async (state: string, _nonce: string, _verifier: string, wantsPlan = false) =>
      'https://example.invalid/?state=' + state + '&plan=' + wantsPlan,
    exchange: async (code: string) => ({ owner: code, name: 'Learner', token: 'synthetic', ttl: 120000 }),
    generate: async () => {
      throw new ClientError('Access was revoked.', 403);
    },
  };
  const app = await makeApp({ env: {}, provider, repo, serve: false });
  t.after(async () => app.close());
  let session = '';
  async function authorize(plan: boolean, owner: string) {
    const auth = await app.inject({ url: '/auth/openai' + (plan ? '?plan=1' : ''), headers: { cookie: session } });
    const q = new URL(auth.headers.location!).searchParams;
    assert.equal(q.get('plan'), String(plan));
    const login = auth.cookies.find((c) => c.name === 'atlas-login')!;
    const params = {
      url: '/auth/callback?state=' + q.get('state') + '&code=' + owner,
      headers: { cookie: login.name + '=' + login.value + '; ' + session },
    };
    const res = await app.inject(params);
    assert.equal((await app.inject(params)).headers.location, '/teach/?error=signin');
    const c = res.cookies.find((c) => c.name === 'atlas-session');
    if (c) session = c.name + '=' + c.value;
    return res.headers.location;
  }
  const caps = async () =>
    (await app.inject({ url: '/api/capabilities', headers: { cookie: session } })).json().account;
  assert.equal(await authorize(false, 'one'), '/teach/');
  assert.equal((await caps()).granted, false);
  assert.equal(await authorize(true, 'other'), '/teach/?error=signin');
  assert.equal((await caps()).id, 'one');
  assert.equal(await authorize(true, 'one'), '/teach/');
  assert.equal((await caps()).granted, true);
  const ask = async (model: string) =>
    app.inject({
      url: '/api/ai',
      method: 'POST',
      headers: { cookie: session, 'x-atlas': 'classroom', origin: 'http://127.0.0.1:4190' },
      payload: { task: 'ask', context: '', model, prompt: 'What is area?' },
    });
  assert.equal((await ask('unsupported')).statusCode, 422);
  assert.equal((await caps()).granted, true);
  assert.equal((await ask('auto')).statusCode, 403);
  assert.equal((await caps()).granted, false);
  assert.equal((await caps()).id, 'one');
});

test('the authorized model returns structured lessons, handwriting and quota errors without live calls', async (t) => {
  const { providers } = await import('../src/providers.ts');
  const { ClientError } = await import('../src/repository.ts');
  const service = providers({
    ATLAS_PLAN_SCOPES: 'synthetic',
    ATLAS_MODELS: '[{"id":"fixture","image":true},{"id":"hidden","image":true}]',
    ATLAS_RESPONSES_URL: 'https://api.openai.com/v1/responses',
  });
  const { signal } = new AbortController();
  const lesson = { ...catalogue[0].plan, steps: [{ ...catalogue[0].plan.steps[0], options: ['5', '25', '30'] }] };
  let output = JSON.stringify(lesson);
  let status = 200;
  const f = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === 'https://api.openai.com/v1/models') {
      const authorized = new Headers(init.headers).get('authorization') === 'Bearer temporary';
      return Response.json({
        models: [
          { slug: 'outside', display_name: 'Not configured', visibility: 'list' },
          { slug: 'hidden', visibility: 'hidden' },
          { slug: 'fixture', visibility: authorized ? 'list' : 'hidden', input_modalities: ['text', 'image'] },
        ],
      });
    }
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(String(init.body));
    assert.equal(body.store, false);
    assert.equal(body.stream, true);
    assert.equal(body.model, 'fixture');
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer temporary');
    return new Response(
      'data: ' +
        JSON.stringify({ type: 'response.output_text.delta', delta: output }) +
        '\n\ndata: {"type":"response.completed"}\n\n',
      { status },
    );
  });
  const request = { task: 'plan' as const, prompt: 'squares', model: 'auto', context: '' };
  const result = await service.generate(request, 'temporary', signal);
  assert.deepEqual(result, { plan: lesson });
  output = JSON.stringify({
    ...lesson,
    steps: [
      {
        ...lesson.steps[0],
        n: 5,
        question: 'How many unit tiles fill a 5 by 5 square?',
        options: ['20', '25', '30'],
        answer: '20',
      },
    ],
  });
  await assert.rejects(
    service.generate(request, 'temporary', signal),
    (e: unknown) => e instanceof ClientError && e.status === 502,
  );
  const activities = { ...lesson, steps: catalogue[0].plan.steps.slice(-2) };
  output = JSON.stringify(activities);
  assert.deepEqual(await service.generate(request, 'temporary', signal), { plan: activities });
  output = '36 ÷ [?] = 18';
  assert.deepEqual(
    await service.generate({ ...request, task: 'read', image: 'data:image/png;base64,abcd' }, 'temporary', signal),
    { text: output },
  );
  output = '{}';
  await assert.rejects(
    service.generate(request, 'temporary', signal),
    (e: unknown) => e instanceof ClientError && e.status === 502,
  );
  status = 429;
  await assert.rejects(
    service.generate(request, 'temporary', signal),
    (e: unknown) => e instanceof ClientError && e.status === 429,
  );
  await assert.rejects(
    service.generate({ ...request, model: 'hidden' }, 'temporary', signal),
    /No authorized model/,
  );
  await assert.rejects(
    service.generate({ ...request, model: 'fixture' }, 'another-account', signal),
    /No authorized model/,
  );
  assert.equal(f.mock.callCount(), 8);
});
