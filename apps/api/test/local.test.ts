import { randomUUID } from 'node:crypto';
import { guidedOutline, initialFrame, activity } from '../../../packages/teacher/src/live/activities.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT, exportJWK } from 'jose';
import { makeApp } from '../src/app.ts';
import type { installation } from '../src/local-auth.ts';
import { catalogue } from '../../web/src/classroom/lessons.ts';
import { hash } from '../src/repository.ts';

const origin = 'http://127.0.0.1:4187';
const host = '127.0.0.1:4187';
const issuer = 'https://auth.openai.com';
const client = 'oaiapp_integration_test';
const resource = 'https://api.openai.com/v1';
type Install = Awaited<ReturnType<typeof installation>>;
const createInstall = (): Install => {
  const records = new Map<string, Parameters<Install['write']>[1]>();
  return {
    hostId: 'urn:uuid:206f2972-73a0-4acf-9842-c38012242983',
    async read(id) {
      return records.get(id);
    },
    async write(id, data) {
      records.set(id, data);
    },
  };
};
test('personal server rejects public origins, bad host, cross-site changes and unverified callbacks', async (t) => {
  await assert.rejects(
    makeApp({ local: createInstall(), env: { ATLAS_ORIGIN: 'https://example.org' }, serve: false }),
    /loopback/,
  );
  const app = await makeApp({ local: createInstall(), env: { ATLAS_ORIGIN: origin }, serve: false });
  t.after(async () => app.close());
  const get = (url: string, headers = {}) => app.inject({ url, headers: { host, ...headers } });
  assert.equal((await get('/api/capabilities', { host: 'example.com' })).statusCode, 403);
  assert.equal((await get('/api/capabilities')).json().login, true);
  assert.equal((await get('/auth/openai', { 'sec-fetch-site': 'cross-site' })).headers.location, '/teach/');
  assert.equal((await app.inject({ method: 'POST', url: '/api/ai', headers: { host } })).statusCode, 403);
  const start = await get('/auth/openai');
  const txn = start.cookies.find((c) => c.name.endsWith('-login'))!;
  const cookie = txn.name + '=' + txn.value;
  const query = new URL(start.headers.location!).searchParams;
  const denied = '/auth/callback?error=access_denied&state=' + query.get('state');
  assert.equal((await get(denied)).headers.location, '/teach/?error=browser');
  assert.equal(
    (await get('/auth/callback?state=bad&code=nocode', { cookie })).headers.location,
    '/teach/?error=state',
  );
  assert.equal((await get(denied, { cookie })).headers.location, '/teach/?error=declined');
  assert.equal((await get(denied, { cookie })).headers.location, '/teach/?error=expired');
  assert.equal((await get('/api/capabilities', { cookie })).json().account, null);
});
test('untrusted certificate fails closed without exposing the authorization code or network error', async (t) => {
  const app = await makeApp({ local: createInstall(), env: { ATLAS_ORIGIN: origin }, serve: false });
  t.after(async () => app.close());
  const log = t.mock.method(console, 'warn', () => {});
  const upstream = t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('private network details', { cause: { code: 'SELF_SIGNED_CERT_IN_CHAIN' } });
  });
  const start = await app.inject({ url: '/auth/openai', headers: { host } });
  const txn = start.cookies.find((c) => c.name.endsWith('-login'))!;
  const headers = { host, cookie: txn.name + '=' + txn.value };
  const state = new URL(start.headers.location!).searchParams.get('state');
  const parts = '/auth/callback?code=private-code&state=' + state + '&client_id=';
  const callback = await app.inject({ url: parts + 'opaque-issued-id', headers });
  assert.equal(callback.headers.location, '/teach/?error=certificate');
  assert.equal((await app.inject({ url: '/api/capabilities', headers })).json().account, null);
  assert.equal(
    (await app.inject({ url: parts + 'opaque-issued-id', headers })).headers.location,
    '/teach/?error=expired',
  );
  assert.equal(upstream.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ['Canvas Atlas local sign-in failed', 'exchange', 'certificate']);
});
test('personal sign-in, consent, account catalogue, lesson, revocation and returning registration use no API key', async (t) => {
  const app = await makeApp({ local: createInstall(), env: { ATLAS_ORIGIN: origin }, serve: false });
  t.after(async () => app.close());
  const jar = new Map<string, string>();
  let owner = '';
  let expected = 'approved';
  const call = async (url: string, payload?: object, stream = false) => {
    const cookie = Array.from(jar)
      .map((k) => k.join('='))
      .join('; ');
    const r = await app.inject({
      url,
      method: payload ? 'POST' : 'GET',
      payload,
      headers: {
        origin,
        host,
        cookie,
        'X-Atlas': 'classroom',
        'X-Atlas-Account': owner,
        ...(stream ? { accept: 'application/x-ndjson' } : {}),
      },
    });
    for (const c of r.cookies) {
      if (c.value) jar.set(c.name, c.value);
      else jar.delete(c.name);
    }
    return r;
  };
  const pair = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(pair.publicKey)), alg: 'RS256', kid: 'atlas' };
  const plan = { ...catalogue[0].plan, steps: [{ ...catalogue[0].plan.steps[0], options: ['5', '25', '30'] }] };
  const goal = guidedOutline('square roots', []).goals[0];
  const event = { kind: 'answer' as const, method: 'typed' as const, text: '18' };
  const feedback = activity(goal, initialFrame(goal), event);
  let flow: URLSearchParams,
    allowed = false,
    invalid = false,
    spent = 0,
    revoked = false,
    models = 0,
    refreshes = 0;
  t.mock.method(globalThis, 'fetch', async (input: string | URL, opts: RequestInit) => {
    const url = String(input);
    const body = opts.body as URLSearchParams;
    if (url === issuer + '/.well-known/jwks.json') return Response.json({ keys: [jwk] });
    if (url === issuer + '/api/accounts/oauth/revoke') {
      assert.equal(body.get('token'), 'rotation');
      revoked = true;
      return new Response();
    }
    if (url === issuer + '/api/accounts/oauth/token') {
      assert.equal(body.get('client_id'), client);
      assert.equal(body.get('resource'), resource);
      assert.ok(!body.has('client_secret'));
      if (body.get('grant_type') === 'refresh_token') {
        assert.equal(body.get('refresh_token'), 'first-refresh');
        refreshes++;
        return Response.json({
          token_type: 'Bearer',
          access_token: 'fresh-access',
          refresh_token: 'rotation',
          expires_in: 3600,
        });
      }
      assert.equal(hash(body.get('code_verifier')!), flow.get('code_challenge'));
      assert.equal(body.get('redirect_uri'), flow.get('redirect_uri'));
      const id_token = await new SignJWT({ nonce: invalid ? 'bad' : flow.get('nonce'), name: 'Learner' })
        .setProtectedHeader({ alg: 'RS256', kid: 'atlas' })
        .setIssuer(issuer)
        .setAudience(client)
        .setSubject('person-one')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(pair.privateKey);
      return Response.json({
        token_type: 'Bearer',
        access_token: 'stub',
        refresh_token: 'first-refresh',
        scope: allowed ? flow.get('scope') : 'openid profile email',
        id_token,
        expires_in: 30,
      });
    }
    assert.equal(new Headers(opts.headers).get('authorization'), 'Bearer fresh-access');
    if (url === resource + '/models') {
      models++;
      return Response.json({
        models: [
          { slug: 'unavailable', visibility: 'hide' },
          ...(models > 1
            ? [{ slug: 'second', visibility: 'list', display_name: 'A second choice', input_modalities: ['text'] }]
            : []),
          { slug: 'approved', visibility: 'list', display_name: 'Approved', input_modalities: ['text', 'image'] },
        ],
      });
    }
    assert.equal(url, resource + '/responses');
    const req = JSON.parse(String(body));
    assert.equal(req.store, false);
    assert.equal(req.stream, true);
    assert.equal(req.model, expected);
    spent++;
    return new Response(
      'data: ' +
        JSON.stringify({
          type: 'response.output_text.delta',
          delta: JSON.stringify(JSON.parse(req.input[0].content[0].text).command ? feedback : plan),
        }) +
        '\n\ndata: ' +
        JSON.stringify({ type: 'response.completed', response: { model: req.model + '-snapshot' } }) +
        '\n\n',
    );
  });
  async function auth(path: string, first: boolean) {
    const start = await call(path);
    const auth = new URL(start.headers.location!);
    assert.equal(auth.origin, issuer);
    flow = auth.searchParams;
    assert.equal(flow.get('client_id'), first ? 'dynamic_agent_client' : client);
    assert.equal(flow.get('redirect_uri'), origin + '/auth/callback');
    assert.equal(flow.get('agent_name_hint'), first ? 'Canvas Atlas' : null);
    assert.equal(flow.get('prompt'), path.includes('plan=1') ? 'consent' : null);
    assert.ok(flow.get('scope')?.includes('chatgpt.tokens.use.direct'));
    return call('/auth/callback?code=example&state=' + flow.get('state') + (first ? '&client_id=' + client : ''));
  }
  invalid = true;
  assert.equal((await auth('/auth/openai', true)).headers.location, '/teach/?error=identity');
  invalid = false;
  assert.equal((await auth('/auth/openai', true)).headers.location, '/teach/');
  const info = (await call('/api/capabilities')).json().account;
  owner = info.id;
  assert.equal(info.granted, false);
  assert.equal(models, 0);
  const req = { task: 'plan', model: 'auto', prompt: 'Squares', context: '' };
  assert.equal((await call('/api/ai', req)).statusCode, 403);
  allowed = true;
  assert.equal((await auth('/auth/openai?plan=1', false)).headers.location, '/teach/');
  const response = await call('/api/capabilities');
  assert.doesNotMatch(response.body, /fresh-access|rotation|first-refresh/);
  const user = response.json().account;
  assert.equal(user.id, owner);
  assert.equal(user.granted, true);
  assert.deepEqual(user.models, [{ id: 'approved', name: 'Approved', image: true }]);
  assert.equal(user.welcome, true);
  assert.equal((await call('/api/welcome', {})).statusCode, 200);
  assert.equal((await call('/api/ai', { ...req, model: 'unavailable' })).statusCode, 422);
  assert.equal(spent, 0);
  assert.deepEqual((await call('/api/ai', req)).json(), { plan });
  assert.equal(spent, 1);
  assert.equal(refreshes, 1);
  const lesson = randomUUID(),
    key = randomUUID();
  const command = {
    lesson,
    key,
    revision: 0,
    goal,
    step: 'goal-1',
    event,
    frame: { rows: 6, variable: 0, focus: '', helped: false, repairs: 0, success: false },
  };
  const turn = { ...req, task: 'turn', command };
  const result = await call('/api/ai', turn);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.json().reply, feedback);
  assert.deepEqual((await call('/api/ai', turn)).json(), result.json());
  const url = '/api/lessons/' + lesson + '/events?after=0&key=' + key;
  const replay = await call(url);
  assert.match(String(replay.headers['content-type']), /^text\/event-stream/);
  assert.match(replay.body, /id: 1\nevent: turn/);
  assert.deepEqual(JSON.parse(replay.body.split('data: ')[1]).reply, feedback);
  assert.equal(spent, 2);
  assert.equal((await call(url.replace('after=0', 'after=1'))).statusCode, 204);
  const updated = (await call('/api/capabilities?refresh=models')).json().account;
  assert.deepEqual(
    updated.models.map((m: { id: string }) => m.id),
    ['second', 'approved'],
  );
  assert.equal(updated.liveEvents, true);
  assert.equal(
    (await call('/api/ai', { ...req, task: 'read', model: 'second', image: 'data:image/png;base64,abcd' }))
      .statusCode,
    422,
  );
  expected = 'second';
  const second = { ...turn, model: 'second', command: { ...command, revision: 1, key: randomUUID() } };
  const stream = await call('/api/ai', second, true);
  assert.match(String(stream.headers['content-type']), /application\/x-ndjson/);
  const messages = stream.body
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.deepEqual(messages.map((m) => m.phase).filter(Boolean), ['thinking', 'composing', 'checking']);
  assert.equal(messages.at(-1).result.revision, 2);
  assert.deepEqual(messages.at(-1).result.modelUse, { requested: 'second', reported: 'second-snapshot' });
  assert.doesNotMatch(stream.body, /fresh-access|response.output_text.delta/);
  assert.equal(spent, 3);
  assert.equal((await call('/api/logout', {})).json().revoked, true);
  assert.equal(revoked, true);
  assert.equal((await call(url)).statusCode, 401);
  assert.equal((await call('/api/capabilities')).json().account, null);
  assert.equal((await call('/api/ai', req)).statusCode, 401);
  assert.equal((await auth('/auth/openai', false)).headers.location, '/teach/');
  assert.equal((await call('/api/capabilities')).json().account.welcome, false);
});
