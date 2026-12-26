import { classroomRequest } from '../student-safety.ts';
// The public live demo: the classroom's guided lessons with student memory, and AI lessons on any topic from a free
// open model on Groq (see tutor.ts). No ChatGPT sign-in, no local voice, no saved library on the server: every
// visitor gets a demo class of their own, and the Geniffy and Groq keys stay on this server.
import Fastify from 'fastify';
import { tabSpeech } from '../tab-speech.ts';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import { z } from 'zod';
import type { FastifyRequest } from 'fastify';
import type { Account } from '../../../../packages/protocol/src/classroom.ts';
import { ClientError } from '../repository.ts';
import { classRoutes, type ClassSource } from '../memory/routes.ts';
import { deliver } from '../teaching/stream.ts';
import { eventRoutes, turnQueue } from '../teaching/session.ts';
import { DEMO_MODEL, NEMOTRON, SUPER, nemotronTutor, type Tutor } from './tutor.ts';

export async function makeDemoApp(options: {
  origin: string;
  classes: ClassSource;
  secret: Buffer;
  site?: string;
  /** Answers and students that may be saved to memory per day across the whole demo. */
  dailyWrites: number;
  /** AI lessons on any topic. Without it the demo offers the guided lessons only. */
  tutor?: Tutor;
  nemotron?: Tutor;
  /** AI requests per day across the whole demo, and for one visitor. */
  dailyAi?: number;
  visitorAi?: number;
}) {
  const { origin } = options;
  const secure = origin.startsWith('https://');
  // Behind the host's proxy the visitor's address is in X-Forwarded-For; rate limits must use it.
  const app = Fastify({ logger: false, bodyLimit: 2 * 1024 * 1024, requestTimeout: 70000, trustProxy: true });
  // The limit protects the API and sign-in. Pages, fonts and images are not counted: a page load fetches dozens of
  // them, and a few reloads used to lock the visitor out.
  await app.register(rateLimit, {
    max: 160,
    timeWindow: '1 minute',
    allowList: (req) => !/^\/api\//.test(req.url),
  });
  app.setErrorHandler((e, _, reply) => {
    if (e instanceof ClientError)
      return reply.code(e.status).send({ message: e.message, ...(e.code ? { code: e.code } : {}) });
    if (e instanceof z.ZodError) return reply.code(400).send({ message: 'This request could not be validated.' });
    const status = Number((e as { statusCode?: number }).statusCode);
    if ([400, 404, 413, 429].includes(status))
      return reply.code(status).send({ message: status === 429 ? 'Please slow down a little.' : 'Check the request.' });
    console.warn('Demo request failed: ' + (e as Error).message);
    return reply.code(500).send({ message: 'The demo is temporarily unavailable. Please retry.' });
  });
  app.addHook('onRequest', async (req, reply) => {
    reply.headers({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      ...(secure ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    });
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'private, no-store');
    // Changes come only from this site's own pages.
    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      (req.headers.origin !== origin || req.headers['x-atlas'] !== 'classroom')
    )
      throw new ClientError('Invalid request origin.', 403);
  });
  let day = '',
    writes = 0;
  const allowWrite = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) [day, writes] = [today, 0];
    return ++writes <= options.dailyWrites;
  };
  // The existing origin check and API rate limit also cover personal narration.
  await app.register(async (voice) => tabSpeech(voice), { prefix: '/api/speech' });
  app.get('/health', async () => ({ ok: true }));
  app.get('/teach', async (_, reply) => reply.redirect('/teach/'));
  const { tutor, nemotron } = options;
  // This ID is shared by all demo users. Never attach personal credentials to the account.
  const personal = new Map<string, { tutor: Tutor; until: number }>();
  const ttl = 60 * 60 * 1000;
  function expire() {
    for (const [id, item] of personal) if (item.until <= Date.now()) personal.delete(id);
  }
  const timer = setInterval(expire, 60000);
  timer.unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
    personal.clear();
  });
  function visitorModel(req: FastifyRequest) {
    const tab = req.headers['x-atlas-tutor'];
    if (typeof tab !== 'string') return;
    const current = personal.get(tab);
    if (current && current.until > Date.now()) return current;
  }
  if (tutor && !nemotron) {
    app.post('/api/nvidia', { bodyLimit: 1024, config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (req) => {
      const tab = z.uuid().parse(req.headers['x-atlas-tutor']);
      const { key } = z.object({ key: z.union([z.literal(''), z.string().regex(/^nvapi-[A-Za-z0-9_-]{16,480}$/)]) }).strict().parse(req.body);
      expire();
      if (!key) personal.delete(tab);
      else {
        if (!personal.has(tab) && personal.size >= 2000)
          throw new ClientError('The classroom is busy. Reconnect later.', 429);
        personal.set(tab, { tutor: nemotronTutor(key), until: Date.now() + ttl });
      }
      return { connected: !!key };
    });
  }
  function accountFor(req: FastifyRequest): Account | null {
    const own = visitorModel(req);
    if (!tutor && !nemotron) return null;
    return {
      id: 'demo',
      name: 'Live demo',
      provider: tutor ? 'Groq' : 'NVIDIA',
      nvidia: nemotron ? 'hosted' : own ? 'personal' : 'connect',
      granted: true,
      planAvailable: false,
      tutor: true,
      eventReplay: true,
      liveEvents: true,
      models: [...(tutor ? [DEMO_MODEL] : []), ...(nemotron ? [SUPER, NEMOTRON] : own ? [NEMOTRON] : [])],
      local: true,
      hostedVoice: false,
      keys: [],
      storage: false,
    };
  }
  app.get('/api/capabilities', async (req) => ({ login: false, local: false, demo: true, account: accountFor(req) }));
  const recall = classRoutes(app, options.classes, options.secret, {
    cookiePrefix: secure ? '__Host-atlas-' : 'atlas-demo-',
    secure,
    syllabusBytes: 1024 * 1024,
    allowWrite,
  });
  if (tutor || nemotron) {
    const dailyAi = options.dailyAi ?? 250,
      visitorAi = options.visitorAi ?? 60;
    let aiDay = '',
      aiTotal = 0;
    const perVisitor = new Map<string, number>();
    const spend = (visitor: string) => {
      const today = new Date().toISOString().slice(0, 10);
      if (today !== aiDay) {
        [aiDay, aiTotal] = [today, 0];
        perVisitor.clear();
      }
      const used = perVisitor.get(visitor) ?? 0;
      if (aiTotal >= dailyAi || used >= visitorAi)
        throw new ClientError(
          'Today’s free AI allowance for the live demo is used up. Fractions and the prepared lessons still work.',
          429,
          'limit',
        );
      aiTotal++;
      perVisitor.set(visitor, used + 1);
    };
    // A visitor is their demo class (from its signed cookie), or their address before they have one.
    const visitor = async (req: FastifyRequest) => {
      const memory = await options.classes.find(req, undefined, false);
      return memory ? 'class:' + memory.id : 'ip:' + req.ip;
    };
    const runTurn = turnQueue();
    eventRoutes(app, runTurn, visitor);
    app.post('/api/ai', { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (req, reply) => {
      const input = classroomRequest(req.body);
      const own = input.model === NEMOTRON.id ? visitorModel(req) : undefined;
      const selected = input.model === DEMO_MODEL.id ? tutor
        : input.model === SUPER.id ? nemotron
        : input.model === NEMOTRON.id ? nemotron ?? own?.tutor : undefined;
      if (!selected) throw new ClientError(
        input.model === NEMOTRON.id ? 'Reconnect NVIDIA in Settings or select Groq.' : 'Choose an available teaching model.',
        422,
      );
      const who = await visitor(req);
      const ctl = new AbortController();
      reply.raw.once('close', () => ctl.abort());
      return deliver(req, reply, input.task === 'turn', (report) =>
        runTurn(who, input, ctl.signal, async () => {
          // Counted only when a model is really asked: a retried turn is answered from the queue's cache.
          spend(who);
          const notes = ['turn', 'outline', 'study', 'game'].includes(input.task)
            ? await recall(req, [input.command?.goal.title, input.prompt].filter(Boolean).join(': '))
            : undefined;
          if (own) own.until = Date.now() + ttl;
          return selected.generate(input, ctl.signal, report, notes);
        }),
      );
    });
  }
  app.all('/api/*', async () => {
    throw new ClientError('This part of the classroom is not in the live demo.', 404);
  });
  if (options.site) await app.register(fastifyStatic, { root: options.site, index: ['index.html'] });
  return app;
}
