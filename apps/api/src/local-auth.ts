import { classroomRequest } from './student-safety.ts';
import { turnQueue, eventRoutes } from './teaching/session.ts';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRemoteJWKSet, customFetch, jwtVerify } from 'jose';
import { z } from 'zod';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Account } from '../../../packages/protocol/src/classroom.ts';
import { ClientError, hash, random } from './repository.ts';
import { generateLesson, accountModels } from './providers.ts';
import { deliver } from './teaching/stream.ts';
import { DEMO_MODEL, type Tutor } from './demo/tutor.ts';

const issuer = 'https://auth.openai.com';
const resource = 'https://api.openai.com/v1';
const identity = ['openid', 'profile', 'email'];
const direct = 'chatgpt.tokens.use.direct';
const scopes = [...identity, 'offline_access', 'resource.invoke', direct];
// The issuer's client ID is opaque. The initial registration alias is never an issued ID.
const registrationId = z
  .string()
  .regex(/^[!-~]{1,512}$/)
  .refine((id) => id !== 'dynamic_agent_client');
const mapping = z.object({ client: registrationId, owner: z.string(), welcomed: z.boolean() });
type Mapping = z.infer<typeof mapping>;
const tokenResponse = z.object({
  token_type: z.string().regex(/^Bearer$/i),
  scope: z.string().optional(),
  id_token: z.string().optional(),
  access_token: z.string().min(1),
  refresh_token: z.string().optional(),
  expires_in: z.number().positive(),
});
type Transaction = {
  state: string;
  nonce: string;
  verifier: string;
  until: number;
  saved?: Mapping;
  registration: string;
};
type Session = {
  owner: string;
  name: string;
  client: string;
  registration: string;
  welcomed: boolean;
  access: string;
  refresh?: string;
  expiry: number;
  until: number;
  allowed: boolean;
  models: Account['models'];
  modelsChecked?: number;
  listing?: Promise<Account['models']>;
  refreshing?: Promise<void>;
  stop: AbortController;
};
type Install = {
  hostId: string;
  read: (key: string) => Promise<Mapping | undefined>;
  write: (key: string, record: Mapping) => Promise<void>;
};

// Only fixed diagnostic codes can cross the callback boundary. OAuth responses,
// exception messages and URLs can contain private details.
type SignInStep = 'registration' | 'exchange' | 'identity' | 'account' | 'storage';
function failureCode(error: unknown, step: SignInStep) {
  const cause = error instanceof Error ? error.cause : undefined;
  const code = String((cause as NodeJS.ErrnoException)?.code ?? (error as NodeJS.ErrnoException)?.code ?? '');
  if (
    /^(?:SELF_SIGNED_CERT_IN_CHAIN|DEPTH_ZERO_SELF_SIGNED_CERT|UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT_LOCALLY|CERT_HAS_EXPIRED|ERR_TLS_CERT_ALTNAME_INVALID)$/.test(
      code,
    )
  )
    return 'certificate';
  if (
    error instanceof Error &&
    (error.name === 'TimeoutError' ||
      [
        'ERR_JWKS_TIMEOUT',
        'ENOTFOUND',
        'ETIMEDOUT',
        'ECONNRESET',
        'ECONNREFUSED',
        'EAI_AGAIN',
        'UND_ERR_CONNECT_TIMEOUT',
      ].includes(code))
  )
    return 'connection';
  if (code === 'ERR_JWT_EXPIRED') return 'expired';
  if (error instanceof ClientError && error.status === 503) return 'service';
  return step;
}

// Only the install ID and account registration mapping survive a local server restart.
// Keep OAuth tokens, authorization codes and PKCE values out of files and browser storage.
export async function installation(dir: string): Promise<Install> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const name = join(dir, 'host-id');
  try {
    await writeFile(name, 'urn:uuid:' + randomUUID(), { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
  }
  const hostId = (await readFile(name, 'utf8')).trim();
  if (!/^urn:uuid:[0-9a-f-]{36}$/.test(hostId)) throw Error('Invalid local installation ID.');
  const path = (key: string) => join(dir, hash(key) + '.json');
  return {
    hostId,
    async read(key) {
      if (!key) return;
      try {
        return mapping.parse(JSON.parse(await readFile(path(key), 'utf8')));
      } catch (e) {
        // A missing record (folder moved, re-cloned or cleaned) or an unreadable one means "not registered here":
        // the caller starts a fresh registration instead of failing every request for the cookie's lifetime.
        const code = (e as NodeJS.ErrnoException).code;
        if (code === undefined || code === 'ENOENT') return;
        throw e;
      }
    },
    async write(key, record) {
      await writeFile(path(key), JSON.stringify(mapping.parse(record)), { mode: 0o600 });
    },
  };
}
async function exchange(params: Record<string, string>) {
  const result = await fetch(issuer + '/api/accounts/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    body: new URLSearchParams({ ...params, resource }),
  });
  if (result.status === 429 || result.status >= 500)
    throw new ClientError('The sign-in service is temporarily unavailable.', 503);
  if (!result.ok) throw new ClientError('Sign in again to continue with your ChatGPT plan.', 401);
  return tokenResponse.parse(await result.json());
}
function hasPlan(scope: string) {
  const granted = scope.split(/\s+/);
  return granted.includes(direct) && granted.includes('resource.invoke');
}
async function token(s: Session) {
  if (!s.allowed) throw new ClientError('ChatGPT plan permission is required.', 403);
  if (s.expiry - Date.now() < 60000) {
    s.refreshing ??= (async () => {
      if (!s.refresh) throw new ClientError('Please reconnect your ChatGPT account.', 401);
      const next = await exchange({ grant_type: 'refresh_token', client_id: s.client, refresh_token: s.refresh });
      s.stop.signal.throwIfAborted();
      s.access = next.access_token;
      s.refresh = next.refresh_token ?? s.refresh;
      s.expiry = Date.now() + next.expires_in * 1000;
      if (next.scope !== undefined) s.allowed = hasPlan(next.scope);
    })().finally(() => {
      s.refreshing = undefined;
    });
    await s.refreshing;
  }
  if (!s.allowed) throw new ClientError('Reconnect to enable ChatGPT plan use.', 403);
  s.stop.signal.throwIfAborted();
  return s.access;
}
async function revoke(s: Session) {
  s.stop.abort();
  if (!s.refresh) return true;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(issuer + '/api/accounts/oauth/revoke', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
        body: new URLSearchParams({ client_id: s.client, token: s.refresh, token_type_hint: 'refresh_token' }),
      });
      if (r.ok) return true;
      if (r.status < 500) return false;
    } catch {
      /* A local sign-out can still complete if OpenAI is unreachable. */
    }
    if (!attempt) await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return false;
}

export async function localRoutes(
  app: FastifyInstance,
  origin: string,
  install: Install,
  // The learning student's memory briefing for the model's prompt, when student memory is on.
  recall: (req: FastifyRequest, cue: string) => Promise<string | undefined> = async () => undefined,
  // A free open model (Groq, with the key in .env) that teaches while nobody is signed in to ChatGPT.
  guestTutor?: Tutor,
) {
  const GUEST = 'local-guest';
  const guestAccount: Account = {
    id: GUEST,
    name: 'Learner',
    provider: 'Groq',
    granted: true,
    planAvailable: false,
    tutor: true,
    eventReplay: true,
    liveEvents: true,
    models: [DEMO_MODEL],
    local: true,
    hostedVoice: false,
    keys: [],
    storage: false,
  };
  const host = new URL(origin);
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
    throw Error('Personal sign-in is only for the local loopback server.');
  const redirect = origin + '/auth/callback';
  const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'), {
    timeoutDuration: 15000,
    [customFetch]: (url, init) => fetch(url, { ...init, redirect: 'error' }),
  });
  const logins = new Map<string, Transaction>(),
    sessions = new Map<string, Session>();
  const prefix = 'atlas-' + host.port + '-';
  const read = (req: FastifyRequest, key: string) => {
    const field = prefix + key + '=';
    return (
      req.headers.cookie
        ?.split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(field))
        ?.slice(field.length) ?? ''
    );
  };
  const cookie = (key: string, value: string, ttl: number) =>
    prefix + key + '=' + value + '; Max-Age=' + ttl + '; Path=/; HttpOnly; SameSite=Lax';
  const cleanup = () => {
    const now = Date.now();
    for (const [k, v] of logins) if (v.until < now) logins.delete(k);
    for (const [k, v] of sessions)
      if (v.until < now) {
        v.stop.abort();
        sessions.delete(k);
      }
  };
  const timer = setInterval(cleanup, 60000);
  timer.unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
    for (const s of sessions.values()) s.stop.abort();
    sessions.clear();
    logins.clear();
  });
  app.addHook('onRequest', async (req) => {
    if (
      req.headers.host !== host.host ||
      !['127.0.0.1', '::ffff:127.0.0.1'].includes(req.raw.socket.remoteAddress ?? '')
    )
      throw new ClientError('This server accepts requests only from its own local address.', 403);
    cleanup();
  });
  const current = (req: FastifyRequest) => {
    const s = sessions.get(read(req, 'session'));
    if (!s) throw new ClientError('Sign in again. Your lesson is still open.', 401);
    if (req.headers['x-atlas-account'] !== s.owner)
      throw new ClientError('Your account changed. Reload before continuing.', 409);
    return s;
  };
  app.get('/auth/openai', async (req, reply) => {
    if (req.headers['sec-fetch-site'] === 'cross-site') return reply.redirect('/teach/');
    const query = req.query as { plan?: string; new?: string };
    const reg = query.new === '1' ? '' : read(req, 'registration');
    const saved = await install.read(reg);
    if (query.plan === '1' && (!saved || sessions.get(read(req, 'session'))?.owner !== saved.owner))
      return reply.redirect('/teach/?error=expired');
    const handle = random();
    const t: Transaction = {
      state: random(),
      nonce: random(),
      verifier: random(),
      until: Date.now() + 600000,
      saved,
      registration: saved ? reg : random(),
    };
    logins.set(handle, t);
    const p = new URLSearchParams({
      client_id: saved?.client ?? 'dynamic_agent_client',
      response_type: 'code',
      redirect_uri: redirect,
      ext_agent_host_id: install.hostId,
      resource,
      scope: scopes.join(' '),
      state: t.state,
      nonce: t.nonce,
      code_challenge_method: 'S256',
      code_challenge: hash(t.verifier),
    });
    if (!saved) p.set('agent_name_hint', 'Canvas Atlas');
    if (query.plan === '1') p.set('prompt', 'consent');
    return reply
      .header('Set-Cookie', cookie('login', handle, 600))
      .redirect(issuer + '/api/accounts/authorize?' + p);
  });
  app.get('/auth/callback', async (req, reply) => {
    const handle = read(req, 'login');
    const pending = logins.get(handle);
    const q = req.query as Record<string, string>;
    if (!handle) return reply.redirect('/teach/?error=browser');
    if (!pending) return reply.redirect('/teach/?error=expired');
    if (pending.state !== q.state) return reply.redirect('/teach/?error=state');
    logins.delete(handle);
    const cleared = cookie('login', '', 0);
    reply.header('Set-Cookie', cleared);
    if (q.error)
      return reply.redirect('/teach/?error=' + (q.error === 'access_denied' ? 'declined' : 'authorization'));
    let step: SignInStep = 'registration';
    try {
      const client = registrationId.parse(q.client_id ?? pending.saved?.client);
      if (pending.saved && client !== pending.saved.client) throw Error();
      step = 'exchange';
      const result = await exchange({
        grant_type: 'authorization_code',
        client_id: client,
        code: z.string().min(1).max(8192).parse(q.code),
        redirect_uri: redirect,
        code_verifier: pending.verifier,
      });
      step = 'identity';
      if (!result.id_token) throw Error();
      const { payload } = await jwtVerify(result.id_token, keys, {
        issuer,
        audience: client,
        requiredClaims: ['sub', 'exp', 'nonce', 'iat'],
        clockTolerance: 5,
        algorithms: ['RS256', 'ES256'],
        maxTokenAge: '10 minutes',
      });
      if (
        !payload.sub ||
        payload.nonce !== pending.nonce ||
        ((payload.azp || (Array.isArray(payload.aud) && payload.aud.length > 1)) && payload.azp !== client)
      )
        throw Error();
      const owner = hash(JSON.stringify([issuer, client, payload.sub]));
      step = 'account';
      if (pending.saved && owner !== pending.saved.owner) throw Error();
      const welcomed = pending.saved?.welcomed ?? false;
      step = 'storage';
      await install.write(pending.registration, { client, owner, welcomed });
      const old = read(req, 'session');
      sessions.get(old)?.stop.abort();
      sessions.delete(old);
      const sid = random();
      sessions.set(sid, {
        name: typeof payload.name === 'string' ? payload.name : 'Learner',
        owner,
        client,
        welcomed,
        registration: pending.registration,
        expiry: Date.now() + result.expires_in * 1000,
        until: Date.now() + 8 * 3600000,
        access: result.access_token,
        refresh: result.refresh_token,
        allowed: hasPlan(result.scope ?? ''),
        models: [],
        stop: new AbortController(),
      });
      return reply
        .header('Set-Cookie', [
          cookie('session', sid, 8 * 3600),
          cookie('registration', pending.registration, 31536000),
        ])
        .redirect('/teach/');
    } catch (error) {
      const reason = failureCode(error, step);
      console.warn('Canvas Atlas local sign-in failed', step, reason);
      return reply.redirect('/teach/?error=' + reason);
    }
  });
  app.get('/api/capabilities', async (req) => {
    const s = sessions.get(read(req, 'session'));
    const info = { local: true, login: true, returning: !!(await install.read(read(req, 'registration'))) };
    if (!s) return { ...info, account: guestTutor ? guestAccount : null };
    let issue = '';
    if (req.headers['x-atlas-account'] && req.headers['x-atlas-account'] !== s.owner)
      throw new ClientError('Your account changed. Reload to continue.', 409);
    const refresh =
      (req.query as { refresh?: string }).refresh === 'models' && req.headers['x-atlas'] === 'classroom';
    if (s.allowed && (refresh || !s.models.length || Date.now() - (s.modelsChecked ?? 0) > 5 * 60 * 1000)) {
      try {
        s.listing ??= token(s)
          .then((access) => accountModels(access, s.stop.signal))
          .finally(() => {
            s.listing = undefined;
          });
        s.models = await s.listing;
        s.modelsChecked = Date.now();
        if (!s.models.length) issue = 'No eligible models were listed for this account.';
      } catch (e) {
        const status = e instanceof ClientError ? e.status : 0;
        if (status === 401) s.allowed = false;
        if (status === 401 || status === 403) s.models = [];
        issue =
          status === 403
            ? 'Plan usage is unavailable for this account or workspace.'
            : status === 401
              ? 'Your session expired. Sign in again.'
              : 'The model list could not load. Reload to try again.';
      }
    }
    const granted = s.allowed && !!s.models.length;
    const account: Account = {
      id: s.owner,
      name: s.name,
      granted,
      planAvailable: !s.allowed,
      models: granted ? s.models : [],
      storage: false,
      keys: [],
      hostedVoice: false,
      tutor: true,
      eventReplay: true,
      liveEvents: true,
      local: true,
      issue:
        issue ||
        (!s.allowed
          ? 'Signed in without ChatGPT plan permission. Enable it in Settings to generate lessons.'
          : ''),
      welcome: granted && !s.welcomed,
    };
    return { ...info, account };
  });
  app.post('/api/welcome', async (req) => {
    const s = current(req);
    await install.write(s.registration, { client: s.client, owner: s.owner, welcomed: true });
    s.welcomed = true;
    return { ok: true };
  });
  app.post('/api/logout', async (req, reply) => {
    const id = read(req, 'session'),
      s = sessions.get(id);
    if (s) current(req);
    sessions.delete(id);
    logins.delete(read(req, 'login'));
    reply.header('Set-Cookie', [cookie('session', '', 0), cookie('login', '', 0)]);
    return { ok: true, revoked: s ? await revoke(s) : true };
  });
  const runTurn = turnQueue();
  eventRoutes(app, runTurn, (req) => {
    if (guestTutor && !sessions.get(read(req, 'session'))) return GUEST;
    const s = current(req);
    if (!s.allowed || !s.models.length) throw new ClientError('Plan access is unavailable.', 403);
    return s.owner;
  });
  app.post('/api/ai', { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } }, async (req, reply) => {
    if (guestTutor && !sessions.get(read(req, 'session'))) {
      const input = classroomRequest(req.body);
      const ctl = new AbortController();
      reply.raw.once('close', () => ctl.abort());
      return deliver(req, reply, input.task === 'turn', (report) =>
        runTurn(GUEST, input, ctl.signal, async () => {
          const notes = ['turn', 'outline', 'study', 'game'].includes(input.task)
            ? await recall(req, [input.command?.goal.title, input.prompt].filter(Boolean).join(': '))
            : undefined;
          return guestTutor.generate(input, ctl.signal, report, notes);
        }),
      );
    }
    const s = current(req);
    const input = classroomRequest(req.body);
    if (input.task === 'read' && !input.image) throw new ClientError('Select handwritten work first.');
    if (!s.allowed || !s.models.length) throw new ClientError('ChatGPT plan access is unavailable.', 403);
    const ctl = new AbortController();
    reply.raw.once('close', () => ctl.abort());
    return deliver(req, reply, input.task === 'turn', async (report) => {
      try {
        const access = await token(s);
        const signal = AbortSignal.any([ctl.signal, s.stop.signal]);
        return await runTurn(s.owner, input, signal, async () => {
          // Before the model answers, recall what matters about this student for this goal.
          const notes = ['turn', 'outline', 'study', 'game'].includes(input.task)
            ? await recall(req, [input.command?.goal.title, input.prompt].filter(Boolean).join(': '))
            : undefined;
          return generateLesson(input, access, signal, s.models, report, notes);
        });
      } catch (e) {
        if (e instanceof ClientError && [401, 403].includes(e.status)) {
          s.allowed = false;
          s.models = [];
        }
        throw e;
      }
    });
  });
}
