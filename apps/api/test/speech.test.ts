import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { blank } from '../../web/src/classroom/store.ts';
import { speechServer } from '../src/local-speech.ts';
import { wav16 } from '../src/kokoro.ts';

const origin = 'http://127.0.0.1:4187';
const nativeFetch = globalThis.fetch;
const wave = wav16(new Float32Array([0, 0.5, -0.55, 0]), 24000);

test('local narration produces non-silent mono 24 kHz WAV audio', () => {
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wave.readUInt32LE(24), 24000);
  assert.equal(wave.readUInt16LE(22), 1);
  assert.equal(wave.readUInt32LE(40), wave.length - 44);
  assert.ok(wave.readInt16LE(46) > 0);
  assert.throws(() => wav16(new Float32Array([0, 0, 0]), 24000), /silent/);
});

test('both Kokoro speakers work without credentials and only the classroom origin is accepted', async (t) => {
  const called: string[] = [];
  const app = await speechServer(origin, {
    prepare: async () => {},
    close: () => {},
    audio: async (text, speaker) => {
      called.push(text + '-' + speaker);
      return wave;
    },
  });
  t.after(async () => app.close());
  const base = await app.listen({ host: '127.0.0.1', port: 0 });
  const headers = { Origin: origin, 'Content-Type': 'application/json', 'X-Atlas-Voice': randomUUID() };
  const status = await nativeFetch(base + '/status', { headers });
  assert.equal((await status.json()).kokoro, true);
  assert.equal(status.headers.get('access-control-allow-origin'), origin);
  assert.equal((await nativeFetch(base + '/status', { headers: { Origin: 'https://example.org' } })).status, 403);
  assert.equal((await nativeFetch(base + '/voice', { method: 'OPTIONS', headers })).status, 204);
  assert.equal((await nativeFetch(base + '/voice', { method: 'POST', headers: { Origin: origin } })).status, 403);
  for (const speaker of ['af_heart', 'am_michael', 'unknown']) {
    const body = JSON.stringify({ text: 'Hello', voice: { ...blank().prefs.voice, provider: 'kokoro', speaker } });
    const res = await nativeFetch(base + '/voice', { method: 'POST', headers, body });
    if (speaker === 'unknown') {
      assert.equal(res.status, 400);
      continue;
    }
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type')!, /audio\/wav/);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), wave);
  }
  assert.deepEqual(called, ['Hello-af_heart', 'Hello-am_michael']);
});

test('continuous voice sends raw PCM to the resident recognizer, from the classroom origin only', async () => {
  const received: number[] = [];
  let closed = false;
  const recognize = Object.assign(async () => ({ text: 'legacy' }), {
    pcm: async (samples: Int16Array) => {
      received.push(samples.length, samples[1]);
      return { text: 'why do both sides match', ms: 12, resident: true };
    },
    resident: () => true,
    close: async () => {
      closed = true;
    },
  });
  const app = await speechServer(origin, undefined, randomUUID(), recognize);
  const base = await app.listen({ host: '127.0.0.1', port: 0 });
  const headers = { Origin: origin, 'Content-Type': 'application/octet-stream', 'X-Atlas-Voice': randomUUID() };
  const status = await (await nativeFetch(base + '/status', { headers: { Origin: origin } })).json();
  assert.equal(status.pcm, true);
  assert.equal(status.resident, true);
  const audio = new Int16Array(16000);
  audio[1] = 1234;
  const body = new Uint8Array(audio.buffer);
  const ok = await nativeFetch(base + '/transcribe-pcm', { method: 'POST', headers, body });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { text: 'why do both sides match', ms: 12, resident: true });
  assert.deepEqual(received, [16000, 1234]);
  // Odd byte counts, tiny clips, a missing tab header and another origin are refused.
  assert.equal((await nativeFetch(base + '/transcribe-pcm', { method: 'POST', headers, body: body.subarray(0, 3201) })).status, 400);
  assert.equal((await nativeFetch(base + '/transcribe-pcm', { method: 'POST', headers, body: body.subarray(0, 100) })).status, 400);
  const { 'X-Atlas-Voice': _, ...noTab } = headers;
  assert.equal((await nativeFetch(base + '/transcribe-pcm', { method: 'POST', headers: noTab, body })).status, 403);
  assert.equal(
    (await nativeFetch(base + '/transcribe-pcm', { method: 'POST', headers: { ...headers, Origin: 'https://example.org' }, body })).status,
    403,
  );
  await app.close();
  assert.equal(closed, true);
});

test('ElevenLabs library and Bengali narration use only the connected tab and selected voice', async (t) => {
  const app = await speechServer(origin);
  t.after(async () => app.close());
  const base = await app.listen({ host: '127.0.0.1', port: 0 });
  const tab = randomUUID();
  const post = (path: string, body: unknown, id = tab) =>
    nativeFetch(base + '/' + path, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Atlas-Voice': id },
      body: JSON.stringify(body),
    });
  const generated: unknown[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api.elevenlabs.io');
    assert.equal(new Headers(init.headers).get('xi-api-key'), 'sample-elevenlabs');
    assert.equal(init.redirect, 'error');
    if (url.pathname === '/v2/voices') {
      if (url.searchParams.get('next_page_token') === 'next')
        return Response.json({ voices: [{ voice_id: 'mine', name: 'Teacher', category: 'cloned', samples: ['private'] }] });
      return Response.json({ voices: [{ voice_id: 'first', name: 'Default' }], has_more: true, next_page_token: 'next' });
    }
    assert.equal(url.pathname, '/v1/text-to-dialogue');
    generated.push(JSON.parse(String(init.body)));
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } });
  });
  assert.equal((await post('connections', { provider: 'elevenlabs', key: 'sample-elevenlabs' })).status, 200);
  assert.equal((await post('eleven-voices', {}, randomUUID())).status, 403);
  assert.deepEqual(await (await post('eleven-voices', {})).json(), [
    { id: 'first', name: 'Default', category: '' },
    { id: 'mine', name: 'Teacher', category: 'cloned' },
  ]);
  const voice = { ...blank().prefs.voice, provider: 'elevenlabs', elevenVoice: 'mine', elevenLanguage: 'bn' };
  const text = 'আজ আমরা আলো নিয়ে শিখব।';
  assert.equal((await post('voice', { voice: { ...voice, elevenLanguage: 'xyz' }, text })).status, 400);
  assert.equal((await post('voice', { voice, text })).status, 200);
  assert.deepEqual(generated, [{ model_id: 'eleven_v4', language_code: 'bn', inputs: [{ text, voice_id: 'mine' }] }]);
  await post('connections', { provider: 'elevenlabs', key: '' });
  assert.equal((await post('eleven-voices', {})).status, 403);
});

test('personal keys are isolated per tab, never returned, removable, and only sent to the selected provider', async (t) => {
  const app = await speechServer(origin);
  t.after(async () => app.close());
  const base = await app.listen({ host: '127.0.0.1', port: 0 });
  const tab = randomUUID();
  const post = (route: string, payload: unknown, id = tab) =>
    nativeFetch(base + '/' + route, {
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Atlas-Voice': id },
      method: 'POST',
      body: JSON.stringify(payload),
    });
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const gnani = url.hostname === 'api.vachana.ai';
    const h = new Headers(init.headers);
    calls.push(url.hostname);
    assert.equal(h.get(gnani ? 'X-API-Key-ID' : 'xi-api-key'), gnani ? 'sample-gnani' : 'sample-elevenlabs');
    assert.equal(h.has(gnani ? 'xi-api-key' : 'X-API-Key-ID'), false);
    assert.equal(init.redirect, 'error');
    if (gnani && JSON.parse(String(init.body)).language === 'bn-IN') {
      assert.deepEqual(JSON.parse(String(init.body)).voice, 'Kalpana');
      return new Response('Private error', { status: 401 });
    }
    return new Response(new Uint8Array(wave));
  });
  assert.equal((await post('connections', { provider: 'gnani', key: 'bad' })).status, 400);
  for (const provider of ['gnani', 'elevenlabs']) {
    const payload = {
      voice: { ...blank().prefs.voice, provider, elevenVoice: 'example' },
      text: 'Hear the teacher.',
    };
    assert.equal((await post('voice', payload)).status, 403);
    const saved = await post('connections', { provider, key: 'sample-' + provider });
    assert.deepEqual(await saved.json(), { keys: [provider] });
    assert.equal((await post('voice', payload, randomUUID())).status, 403);
    assert.equal((await post('voice', payload)).status, 200);
    if (provider === 'gnani') {
      const voice = { ...payload.voice, language: 'bn-IN', voice: 'Kalpana' };
      assert.equal((await post('voice', { ...payload, voice: { ...voice, voice: 'Unknown' } })).status, 400);
      const denied = await post('voice', { ...payload, voice });
      assert.equal(denied.status, 403);
      assert.match((await denied.json()).message, /Gnani API key/);
      assert.deepEqual(await (await post('connections', { provider, key: '' })).json(), { keys: [] });
    } else assert.equal((await post('clear', {})).status, 200);
    assert.equal((await post('voice', payload)).status, 403);
  }
  assert.deepEqual(calls, ['api.vachana.ai', 'api.vachana.ai', 'api.elevenlabs.io']);
  assert.equal(
    (await post('voice', { voice: { ...blank().prefs.voice, provider: 'kokoro' }, text: 'Hello' })).status,
    503,
  );
});
