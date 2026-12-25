import type { Voice, VoiceKey } from '../../../../packages/protocol/src/classroom';

let endpoint = '';
let token = '';
let kokoro = false;
let recognition = false;
let pcm = false;
let resident = false;
export const canListen = () =>
  recognition && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
/** Continuous voice needs raw-PCM recognition from the helper and AudioWorklet capture in the browser. */
export const canConverse = () =>
  pcm && !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode !== 'undefined';
export const residentRecognizer = () => resident;
const phrases = new Map<string, Promise<Blob>>();
const options = { credentials: 'omit', redirect: 'error', cache: 'no-store' } as const;

const visitorEndpoint = '/api/speech';
export function connectDemoVoice() {
  endpoint = visitorEndpoint;
  window.addEventListener('pagehide', clearLocalSpeech);
}

export async function connectLocalVoice() {
  if (location.hostname !== '127.0.0.1' || !location.port) return;
  try {
    const signal = AbortSignal.timeout(3500);
    const response = await fetch('/voice-' + location.port + '.json', { ...options, signal });
    if (!response.ok) return;
    const { port, id } = await response.json();
    if (!/^\d{4,5}$/.test(port) || +port < 1024 || +port > 65535 || !/^[\da-f-]{36}$/.test(id)) return;
    const url = 'http://127.0.0.1:' + port;
    const res = await fetch(url + '/status', { ...options, signal });
    const status = await res.json();
    if (!res.ok || status.id !== id) return;
    endpoint = url;
    kokoro = status.kokoro === true;
    recognition = status.recognition === true;
    pcm = status.pcm === true;
    resident = status.resident === true;
    window.addEventListener('pagehide', clearLocalSpeech);
  } catch {
    // A previous server or missing companion must not prevent access to a lesson.
  }
}

export const hasLocalSpeech = () => !!endpoint;
export const isDemoSpeech = () => endpoint === visitorEndpoint;
export const hasKokoro = () => kokoro;
export function localDefault(voice: Voice): Voice {
  return { ...voice, provider: kokoro ? 'kokoro' : 'off', speaker: voice.speaker ?? 'af_heart', payer: 'own' };
}

export function voiceTitle(v: Voice) {
  switch (v.provider) {
    case 'kokoro':
      return v.speaker === 'am_michael' ? 'Michael · Male' : 'Heart · Female';
    case 'device':
      return 'Device voice';
    case 'elevenlabs':
      return 'ElevenLabs';
    case 'gnani':
      return 'Gnani · ' + v.voice;
    default:
      return 'Captions only';
  }
}

async function call(path: 'connections' | 'eleven-voices' | 'voice' | 'clear' | 'transcribe', body: unknown, signal?: AbortSignal) {
  if (!endpoint) throw Error('Local speech is offline. Restart the personal server and reload this page.');
  if (!token) token = crypto.randomUUID();
  const response = await fetch(endpoint + '/' + path, {
    ...options,
    method: 'POST',
    signal,
    keepalive: path === 'clear',
    headers: {
      'Content-Type': 'application/json',
      'X-Atlas-Voice': token,
      ...(isDemoSpeech() ? { 'X-Atlas': 'classroom' } : {}),
    },
    body: JSON.stringify(body),
  }).catch((error) => {
    if (signal?.aborted) throw error;
    throw Error('Speech is unavailable. Reload the classroom to reconnect.');
  });
  if (!response.ok)
    throw Error((await response.json().catch(() => null))?.message || 'Speech unavailable. Try another voice.');
  return response;
}

export async function transcribe(wav: string, signal: AbortSignal): Promise<string> {
  return (await (await call('transcribe', { wav }, signal)).json()).text;
}

/** Send 16 kHz mono 16-bit samples for recognition. Returns '' for silence or non-speech. */
export async function transcribePcm(samples: Int16Array, signal: AbortSignal) {
  if (!endpoint) throw Error('Local speech is offline. Restart the personal server and reload this page.');
  if (!token) token = crypto.randomUUID();
  const response = await fetch(endpoint + '/transcribe-pcm', {
    ...options,
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/octet-stream', 'X-Atlas-Voice': token },
    body: samples.buffer.slice(samples.byteOffset, samples.byteOffset + samples.byteLength) as ArrayBuffer,
  }).catch((error) => {
    if (signal.aborted) throw error;
    throw Error('Local speech stopped responding. Restart the personal server and reload, or type instead.');
  });
  if (response.status === 400) return { text: '', ms: 0, resident: false };
  if (!response.ok)
    throw Error((await response.json().catch(() => null))?.message || 'Speech recognition is unavailable.');
  return (await response.json()) as { text: string; ms: number; resident: boolean };
}

export async function localElevenVoices(signal: AbortSignal): Promise<import('../../../../packages/protocol/src/eleven').ElevenVoice[]> {
  return (await call('eleven-voices', {}, signal)).json();
}

export async function setLocalKey(provider: VoiceKey, key: string): Promise<VoiceKey[]> {
  const response = await call('connections', { provider, key }, AbortSignal.timeout(6000));
  return (await response.json()).keys;
}

export function clearLocalSpeech() {
  phrases.clear();
  if (!token) return;
  void call('clear', {}).catch(() => {});
  token = '';
}

function english(text: string) {
  const spoken = text
    .replace(/√/g, ' the square root of ')
    .replace(/²/g, ' squared ')
    .replace(/³/g, ' cubed ')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/=/g, ' equals ')
    .replace(/\s+/g, ' ')
    .trim();
  return spoken.length <= 600 ? spoken : text;
}

// Only prefetch local English. Replays and switching back to a voice can reuse recent phrases.
export async function localAudio(voice: Voice, text: string, signal?: AbortSignal) {
  if (voice.provider !== 'kokoro') return (await call('voice', { voice, text }, signal)).blob();
  const key = JSON.stringify([voice.speaker, text]);
  const hit = phrases.get(key);
  if (hit) return hit;
  const audio = call('voice', { voice, text: english(text) }, AbortSignal.timeout(39000)).then((r) => r.blob());
  phrases.set(key, audio);
  if (phrases.size > 12) phrases.delete(phrases.keys().next().value!);
  try {
    return await audio;
  } catch (error) {
    if (phrases.get(key) === audio) phrases.delete(key);
    throw error;
  }
}

/**
 * Queue Kokoro synthesis for the upcoming sentences now, so each one is ready when the previous one ends.
 * Aborting the signal (an interruption or pause) cancels queued work in the helper, so an answer to the
 * student is never stuck behind sentences they will not hear.
 */
export function prefetchSpeech(voice: Voice, texts: string[], signal: AbortSignal) {
  if (!kokoro || voice.provider !== 'kokoro' || signal.aborted) return;
  for (const text of texts) {
    const key = JSON.stringify([voice.speaker, text]);
    if (!text.trim() || phrases.has(key)) continue;
    const audio = call('voice', { voice, text: english(text) }, signal).then((r) => r.blob());
    phrases.set(key, audio);
    if (phrases.size > 12) phrases.delete(phrases.keys().next().value!);
    audio.catch(() => {
      if (phrases.get(key) === audio) phrases.delete(key);
    });
  }
}

export function prime(voice: Voice, text?: string) {
  if (kokoro && voice.provider === 'kokoro' && text) void localAudio(voice, text).catch(() => {});
}
