import { classroomRequest, screenText } from './student-safety.ts';
import { deliver } from './teaching/stream.ts';
import { turnQueue, eventRoutes } from './teaching/session.ts';
import { localRoutes } from './local-auth.ts';
import { classRoutes, singleClass } from './memory/routes.ts';
import type { ClassMemory } from './memory/classroom.ts';
import type { Tutor } from './demo/tutor.ts';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  librarySchema,
  voiceConnection,
  speechRequest,
} from '../../../packages/protocol/src/classroom.ts';
import { elevenVoices, providers, synthesize } from './providers.ts';
import { type Repository, ClientError, random } from './repository.ts';
import { randomBytes } from 'node:crypto';
import type { FastifyRequest } from 'fastify';

function cookie(req: FastifyRequest, name: string) {
  return (
    req.headers.cookie
      ?.split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(name + '='))
      ?.slice(name.length + 1) ?? ''
  );
}
type Options = {
  env: NodeJS.ProcessEnv;
  repo?: Repository;
  provider?: ReturnType<typeof providers>;
  local?: Parameters<typeof localRoutes>[2];
  serve?: boolean;
  site?: string;
  /** Student memory for the personal server: the class (undefined when no Geniffy key) and the cookie secret. */
  memory?: { class?: ClassMemory; secret: Buffer };
  /** Personal server: a free open model that teaches while nobody is signed in to ChatGPT. */
  guestTutor?: Tutor;
};
export async function makeApp({
  env,
  repo,
  provider = providers(env),
  local,
  serve = true,
  site,
  memory,
  guestTutor,
}: Options) {
  const app = Fastify({ logger: false, bodyLimit: 6 * 1024 * 1024, requestTimeout: 70000 });
  const origin = env.ATLAS_ORIGIN ?? 'http://127.0.0.1:4190';
  const secure = origin.startsWith('https://');
  if (!secure && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) throw new Error('HTTPS origin required');
  const prefix = secure ? '__Host-atlas-' : 'atlas-';
  const cookies = (name: string, value: string, seconds: number) =>
    prefix +
    name +
    '=' +
    value +
    '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' +
    seconds +
    (secure ? '; Secure' : '');
  const login = !!(repo && provider.configured);
  const limit = Number(env.ATLAS_VOICE_DAILY_CHARACTERS || 0);
  const hostVoice = !!env.GNANI_API_KEY && Number.isSafeInteger(limit) && limit > 0;
  const sessionID = (req: FastifyRequest) => cookie(req, prefix + 'session');
  const session = async (req: FastifyRequest) => {
    const s = await repo?.session(sessionID(req));
    if (!repo || !s) throw new ClientError('Please sign in again. Your work is still open.', 401);
    if (req.headers['x-atlas-account'] && req.headers['x-atlas-account'] !== s.owner)
      throw new ClientError('Your account changed. Reload before continuing.', 409);
    return s;
  };
  // The limit protects the API and sign-in. Pages, fonts and images are not counted: a page load fetches dozens of
  // them, and a few reloads used to lock the visitor out.
  await app.register(rateLimit, {
    max: 160,
    timeWindow: '1 minute',
    allowList: (req) => !/^\/(?:api|auth)\//.test(req.url),
  });
  app.setErrorHandler((e, _, reply) => {
    if (e instanceof ClientError)
      return reply.code(e.status).send({ message: e.message, ...(e.code ? { code: e.code } : {}) });
    if (e instanceof z.ZodError) return reply.code(400).send({ message: 'This request could not be validated.' });
    const status = Number((e as { statusCode?: number }).statusCode);
    if (status === 429 || status === 413 || status === 400)
      return reply.code(status).send({
        message:
          status === 413
            ? 'This save is too large. Remove unused materials.'
            : 'Check the request or try again shortly.',
      });
    return reply.code(500).send({ message: 'The classroom is temporarily unavailable. Please retry.' });
  });
  app.addHook('onRequest', async (req, reply) => {
    reply.headers({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy':
        req.url.startsWith('/teach/') && local
          ? 'camera=(), microphone=(self), geolocation=()'
          : 'camera=(), microphone=(), geolocation=()',
    });
    if (/^\/(api|auth)\//.test(req.url)) reply.header('Cache-Control', 'private, no-store');
    if (req.method === 'POST' && (req.headers.origin !== origin || req.headers['x-atlas'] !== 'classroom'))
      throw new ClientError('Invalid request origin.', 403);
  });
  app.get('/health', async () => ({ ok: true }));
  app.get('/teach', async (_, reply) => reply.redirect('/teach/'));
  if (local) {
    if (repo || login) throw Error('Personal and hosted services cannot be combined.');
    // The class routes come after the personal routes so their loopback-only check covers them too. The model's
    // prompts read the learning student's briefing through `recall`.
    const recall: { from?: ReturnType<typeof classRoutes> } = {};
    await localRoutes(
      app,
      origin,
      local,
      (req, cue) => recall.from?.(req, cue) ?? Promise.resolve(undefined),
      guestTutor,
    );
    recall.from = classRoutes(app, singleClass(memory?.class), memory?.secret ?? randomBytes(32), {
      cookiePrefix: 'atlas-' + new URL(origin).port + '-',
    });
  } else {
    app.get('/auth/openai', async (req, reply) => {
      if (!login) throw new ClientError('Hosted sign-in is not enabled.', 503);
      const handle = random(),
        state = random(),
        verifier = random(),
        nonce = random();
      const wantsPlan = (req.query as { plan?: string }).plan === '1';
      // Asking for plan use needs a live session. With an expired one, sign in again first, rather than showing
      // the visitor a bare error page.
      const signedIn = wantsPlan ? await repo?.session(sessionID(req)) : undefined;
      if (wantsPlan && !signedIn) return reply.redirect('/auth/openai');
      const grantOwner = signedIn?.owner;
      if (wantsPlan && !provider.models.length) throw new ClientError('Plan access is not enabled.', 403);
      const url = await provider.authorize(state, nonce, verifier, wantsPlan);
      await repo!.challenge(handle, { state, nonce, verifier, grantOwner });
      return reply.header('Set-Cookie', cookies('login', handle, 600)).redirect(url);
    });
    app.get('/auth/callback', async (req, reply) => {
      const handle = cookie(req, prefix + 'login');
      reply.header('Set-Cookie', cookies('login', '', 0));
      try {
        if (!login || !handle) throw Error();
        const saved = await repo!.consume(handle);
        const { code, state } = z
          .object({ code: z.string().min(1).max(8192), state: z.string() })
          .parse(req.query);
        if (!saved || saved.state !== state) throw Error();
        const identity = await provider.exchange(code, saved.verifier, saved.nonce);
        if (saved.grantOwner) {
          const s = await session(req);
          if (!identity.token || identity.owner !== saved.grantOwner || identity.owner !== s.owner) throw Error();
        }
        if (sessionID(req)) await repo!.logout(sessionID(req));
        const id = await repo!.login(
          identity.owner,
          identity.name,
          saved.grantOwner ? identity.token : undefined,
          identity.ttl,
        );
        reply.header('Set-Cookie', cookies('session', id, 86400));
        return reply.redirect('/teach/');
      } catch {
        return reply.redirect('/teach/?error=signin');
      }
    });
    app.get('/api/capabilities', async (req) => {
      const s = await repo?.session(sessionID(req));
      let models: Awaited<ReturnType<typeof provider.listModels>> = [];
      let issue = '';
      if (s?.token) {
        try {
          models = await provider.listModels(s.token, AbortSignal.timeout(16000));
        } catch {
          issue = 'Could not load your available models. Refresh the list to retry.';
        }
      }
      return {
        login,
        account: s
          ? {
              id: s.owner,
              name: s.name,
              planAvailable: provider.models.length > 0,
              granted: !!s.token && models.length > 0,
              models,
              issue,
              liveEvents: true,
              keys: await repo!.providers(s.owner),
              hostedVoice: hostVoice,
              tutor: true,
              eventReplay: true,
              storage: repo!.files,
            }
          : null,
      };
    });
    app.post('/api/logout', async (req, reply) => {
      await repo?.logout(sessionID(req));
      reply.header('Set-Cookie', cookies('session', '', 0));
      return { ok: true };
    });
    app.get('/api/library', async (req) => {
      const { owner } = await session(req);
      return repo!.library(owner);
    });
    app.post('/api/library', async (req) => {
      const { owner } = await session(req);
      const { library, version } = z
        .object({ library: librarySchema, version: z.number().int().nonnegative() })
        .parse(req.body);
      return repo!.save(owner, library, version);
    });
    app.post('/api/clear', async (req) => {
      const { owner } = await session(req);
      return repo!.save(
        owner,
        null,
        z.object({ version: z.number().int().nonnegative() }).parse(req.body).version,
      );
    });
    app.post('/api/connections', async (req) => {
      const { owner } = await session(req);
      const { provider: p, key } = voiceConnection.parse(req.body);
      await repo!.setSecret(owner, p, key);
      return { ok: true };
    });
    app.post('/api/eleven-voices', async (req, reply) => {
      const { owner } = await session(req);
      const key = await repo!.secret(owner, 'elevenlabs');
      if (!key) throw new ClientError('Connect your ElevenLabs key in Settings.', 403);
      const ctl = new AbortController();
      reply.raw.once('close', () => ctl.abort());
      return elevenVoices(key, ctl.signal);
    });
    const runTurn = turnQueue();
    eventRoutes(app, runTurn, async (req) => {
      const s = await session(req);
      if (!s.token) throw new ClientError('Plan access is unavailable.', 403);
      return s.owner;
    });
    app.post('/api/ai', { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } }, async (req, reply) => {
      const s = await session(req);
      if (!s.token) throw new ClientError('A separate ChatGPT plan authorization is required.', 403);
      const input = classroomRequest(req.body);
      if (
        !provider.models.some((m) => (input.model === 'auto' || m.id === input.model) && (!input.image || m.image))
      )
        throw new ClientError('Choose an authorized model for this input or type your work.', 422);
      if (input.task === 'read' && !input.image) throw new ClientError('Select a handwritten region first.');
      const ctl = new AbortController();
      reply.raw.once('close', () => ctl.abort());
      return deliver(req, reply, input.task === 'turn', async (report) => {
        try {
          return await runTurn(s.owner, input, ctl.signal, () =>
            provider.generate(input, s.token!, ctl.signal, report),
          );
        } catch (e) {
          if (e instanceof ClientError && e.status === 403) await repo!.revoke(sessionID(req));
          throw e;
        }
      });
    });
    app.post('/api/voice', { config: { rateLimit: { max: 32, timeWindow: '1 minute' } } }, async (req, reply) => {
      const { owner } = await session(req);
      const { voice, text } = speechRequest.parse(req.body);
      screenText(text);
      if (!['gnani', 'elevenlabs'].includes(voice.provider)) throw new ClientError('Choose a hosted voice.');
      let secret: string | undefined;
      if (voice.payer === 'own') secret = await repo!.secret(owner, voice.provider);
      else if (voice.provider === 'gnani' && hostVoice) {
        if (!(await repo!.consumeVoice(new Date().toISOString().slice(0, 10), text.length, limit)))
          throw new ClientError('Daily voice allowance reached. Continue with captions.', 429);
        secret = env.GNANI_API_KEY;
      }
      if (!secret) throw new ClientError('This provider is not connected.', 403);
      const ctl = new AbortController();
      reply.raw.once('close', () => ctl.abort());
      return synthesize(voice, text, secret, ctl.signal);
    });
  }
  if (serve)
    await app.register(fastifyStatic, {
      root: site ?? fileURLToPath(new URL('../site/', import.meta.url)),
      index: ['index.html'],
    });
  return app;
}
