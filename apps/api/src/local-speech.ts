import { loadRecognizer, type Recognizer } from './teaching/recognition.ts';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { speechRequest, voiceConnection, type VoiceKey } from '../../../packages/protocol/src/classroom.ts';
import { ClientError } from './repository.ts';
import { synthesize } from './providers.ts';
import { loadKokoro } from './kokoro.ts';

type Engine = Awaited<ReturnType<typeof loadKokoro>>;
type Connection = { keys: Partial<Record<VoiceKey, string>>; until: number };

// The companion never receives a ChatGPT token, browser cookie or lesson history.
// Personal provider keys are held in RAM and scoped to one random browser tab.
export async function speechServer(
  origin: string,
  engine?: Engine,
  id: string = randomUUID(),
  recognize?: ((input: Buffer, signal: AbortSignal) => Promise<{ text: string }>) &
    Partial<Pick<Recognizer, 'pcm' | 'resident' | 'close'>>,
) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error('Loopback origin required');
  const app = Fastify({ logger: false, bodyLimit: 8192 });
  const connections = new Map<string, Connection>();
  const ttl = 60 * 60 * 1000;
  const expire = () => {
    for (const [tab, c] of connections) if (c.until < Date.now()) connections.delete(tab);
  };
  const check = setInterval(expire, 60000);
  check.unref();
  app.addHook('onClose', async () => {
    clearInterval(check);
    connections.clear();
    engine?.close();
    await recognize?.close?.();
  });
  await app.register(rateLimit, { max: 150, timeWindow: '1 minute' });
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ClientError) return reply.code(err.status).send({ message: err.message });
    if (err instanceof z.ZodError) return reply.code(400).send({ message: 'Check your voice settings and key.' });
    if ((err as { statusCode?: number }).statusCode === 429)
      return reply.code(429).send({ message: 'Please wait a moment before starting more speech.' });
    return reply
      .code(503)
      .send({ message: 'The teacher could not play audio. Check the selected voice or use captions.' });
  });
  app.addHook('onRequest', async (req, reply) => {
    if (
      req.headers.origin !== origin ||
      req.headers.host !== '127.0.0.1:' + req.raw.socket.localPort ||
      req.raw.socket.remoteAddress !== '127.0.0.1'
    )
      throw new ClientError('This voice service is private.', 403);
    reply.headers({
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'OPTIONS')
      return reply
        .headers({
          'Access-Control-Allow-Headers': 'Content-Type, X-Atlas-Voice',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Max-Age': '600',
        })
        .code(204)
        .send();
    if (req.method === 'POST' && !z.uuid().safeParse(req.headers['x-atlas-voice']).success)
      throw new ClientError('Open voice settings again.', 403);
    expire();
  });
  app.options('/*', async () => {});
  // Raw 16 kHz mono 16-bit PCM for continuous voice. No WAV encoding in the browser.
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: 960000 }, (_req, body, done) =>
    done(null, body),
  );
  app.get('/status', async () => ({
    id,
    kokoro: !!engine,
    recognition: !!recognize,
    pcm: !!recognize?.pcm,
    resident: recognize?.resident?.() ?? false,
  }));
  app.post(
    '/transcribe-pcm',
    { bodyLimit: 960000, config: { rateLimit: { max: 120, timeWindow: '1 minute' } } },
    async (req, reply) => {
      if (!recognize?.pcm) throw new ClientError('Local recognition is unavailable.', 503);
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 3200 || body.length % 2)
        throw new ClientError('Send 16 kHz mono 16-bit audio between 0.1 and 30 seconds.', 400);
      // Copy into an aligned buffer before viewing it as 16-bit samples.
      const samples = new Int16Array(new Uint8Array(body).buffer);
      const ctl = new AbortController();
      reply.raw.once('close', () => ctl.abort());
      return recognize.pcm(samples, ctl.signal);
    },
  );
  app.post(
    '/transcribe',
    { bodyLimit: 1300000, config: { rateLimit: { max: 12, timeWindow: '1 minute' } } },
    async (req, reply) => {
      if (!recognize) throw new ClientError('Local recognition is unavailable.', 503);
      const { wav } = z
        .object({
          wav: z
            .string()
            .max(1280200)
            .regex(/^[A-Za-z0-9+/]+=*$/),
        })
        .strict()
        .parse(req.body);
      const ctl = new AbortController();
      reply.raw.once('close', () => ctl.abort());
      return recognize(Buffer.from(wav, 'base64'), ctl.signal);
    },
  );
  app.post('/connections', async (req) => {
    const { provider, key } = voiceConnection.parse(req.body);
    const tab = String(req.headers['x-atlas-voice']);
    const saved = connections.get(tab) ?? { keys: {}, until: 0 };
    if (key) saved.keys[provider] = key;
    else delete saved.keys[provider];
    saved.until = Date.now() + ttl;
    if (Object.keys(saved.keys).length) connections.set(tab, saved);
    else connections.delete(tab);
    return { keys: Object.keys(saved.keys) };
  });
  app.post('/clear', async (req) => {
    connections.delete(String(req.headers['x-atlas-voice']));
    return { ok: true };
  });
  app.post('/voice', async (req, reply) => {
    const { voice, text } = speechRequest.parse(req.body);
    const control = new AbortController();
    reply.raw.once('close', () => control.abort());
    if (voice.provider === 'kokoro') {
      if (!engine) throw new ClientError('The Kokoro English model is not installed.', 503);
      const data = await engine.audio(text, voice.speaker, control.signal);
      return reply.type('audio/wav').send(data);
    }
    if (voice.payer !== 'own' || !['gnani', 'elevenlabs'].includes(voice.provider))
      throw new ClientError('Select a supported voice.');
    const client = connections.get(String(req.headers['x-atlas-voice']));
    const secret = client?.keys[voice.provider as VoiceKey];
    if (!client || !secret) throw new ClientError('Connect a personal voice key in Settings.', 403);
    client.until = Date.now() + ttl;
    const audio = await synthesize(voice, text, secret, control.signal);
    return reply.type(audio.type).send(Buffer.from(audio.audio, 'base64'));
  });
  return app;
}

export async function startSpeech(classroomPort: number, site = fileURLToPath(new URL('../site/', import.meta.url))) {
  const engine = await loadKokoro().catch(() => {
    console.warn('Kokoro model integrity check failed.');
    return undefined;
  });
  const id = randomUUID();
  const app = await speechServer(
    'http://127.0.0.1:' + classroomPort,
    engine,
    id,
    await loadRecognizer().catch(() => undefined),
  );
  const address = await app.listen({ host: '127.0.0.1', port: 0 });
  // The port and non-secret instance ID allow the browser to detect a stale helper after restart.
  try {
    await writeFile(
      join(site, 'voice-' + classroomPort + '.json'),
      JSON.stringify({ port: new URL(address).port, id }),
    );
  } catch (e) {
    await app.close();
    throw e;
  }
  if (engine) void engine.prepare().catch(() => console.warn('Voice startup will retry on the first request.'));
  return app;
}
