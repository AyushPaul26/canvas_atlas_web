// The public live demo: the classroom's guided lessons with student memory, and nothing that needs a personal
// account. No ChatGPT sign-in, no local voice, no saved library on the server: every visitor gets a demo class of
// their own, and the Geniffy key stays on this server.
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import { z } from 'zod';
import { ClientError } from '../repository.ts';
import { classRoutes, type ClassSource } from '../memory/routes.ts';

export async function makeDemoApp(options: {
  origin: string;
  classes: ClassSource;
  secret: Buffer;
  site?: string;
  /** Answers and students that may be saved to memory per day across the whole demo. */
  dailyWrites: number;
}) {
  const { origin } = options;
  const secure = origin.startsWith('https://');
  // Behind the host's proxy the visitor's address is in X-Forwarded-For; rate limits must use it.
  const app = Fastify({ logger: false, bodyLimit: 2 * 1024 * 1024, requestTimeout: 70000, trustProxy: true });
  await app.register(rateLimit, { max: 160, timeWindow: '1 minute' });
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
  app.get('/health', async () => ({ ok: true }));
  app.get('/teach', async (_, reply) => reply.redirect('/teach/'));
  app.get('/api/capabilities', async () => ({ login: false, local: false, demo: true, account: null }));
  classRoutes(app, options.classes, options.secret, {
    cookiePrefix: secure ? '__Host-atlas-' : 'atlas-demo-',
    secure,
    syllabusBytes: 1024 * 1024,
    allowWrite,
  });
  app.all('/api/*', async () => {
    throw new ClientError('This part of the classroom is not in the live demo.', 404);
  });
  if (options.site) await app.register(fastifyStatic, { root: options.site, index: ['index.html'] });
  return app;
}
