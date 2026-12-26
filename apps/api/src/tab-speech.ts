import { screenText } from './student-safety.ts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { speechRequest, voiceConnection, type VoiceKey } from '../../../packages/protocol/src/classroom.ts';
import { ClientError } from './repository.ts';
import { elevenVoices, synthesize } from './providers.ts';

type Connection = { keys: Partial<Record<VoiceKey, string>>; until: number };
type LocalEngine = Pick<NonNullable<Awaited<ReturnType<typeof import('./kokoro.ts').loadKokoro>>>, 'audio'>;

// Personal and public visitors have no shared voice account. The browser creates a fresh
// random handle per page. No key or handle is returned, logged or saved to the lesson store.
export function tabSpeech(app: FastifyInstance, engine?: LocalEngine) {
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
  });
  app.addHook('preHandler', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    if (!z.uuid().safeParse(req.headers['x-atlas-voice']).success)
      throw new ClientError('Reconnect your voice key in Settings.', 403);
    expire();
  });
  app.post('/connections', { bodyLimit: 8192 }, async (req) => {
    const { provider, key } = voiceConnection.parse(req.body);
    const tab = String(req.headers['x-atlas-voice']);
    const saved = connections.get(tab) ?? { keys: {}, until: 0 };
    if (key && !connections.has(tab) && connections.size >= 5000)
      throw new ClientError('Voice service is busy. Try again later.', 429);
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
  app.post('/eleven-voices', async (req, reply) => {
    const client = connections.get(String(req.headers['x-atlas-voice']));
    const key = client?.keys.elevenlabs;
    if (!client || !key || client.until <= Date.now())
      throw new ClientError('Reconnect your ElevenLabs key in Settings.', 403);
    client.until = Date.now() + ttl;
    const control = new AbortController();
    reply.raw.once('close', () => control.abort());
    return elevenVoices(key, control.signal);
  });
  app.post('/voice', { bodyLimit: 8192 }, async (req, reply) => {
    const { voice, text } = speechRequest.parse(req.body);
    screenText(text);
    const control = new AbortController();
    reply.raw.once('close', () => control.abort());
    if (voice.provider === 'kokoro') {
      if (!engine) throw new ClientError('Local English narration is unavailable.', 503);
      const data = await engine.audio(text, voice.speaker, control.signal);
      return reply.type('audio/wav').send(data);
    }
    if (voice.payer !== 'own' || !['gnani', 'elevenlabs'].includes(voice.provider))
      throw new ClientError('Select a supported voice.');
    const client = connections.get(String(req.headers['x-atlas-voice']));
    const secret = client?.keys[voice.provider as VoiceKey];
    if (!client || !secret || client.until <= Date.now()) throw new ClientError('Connect a personal voice key in Settings.', 403);
    client.until = Date.now() + ttl;
    const audio = await synthesize(voice, text, secret, control.signal);
    return reply.type(audio.type).send(Buffer.from(audio.audio, 'base64'));
  });
}
