// Keeps one whisper.cpp server loaded on a private loopback port so each utterance skips process
// start-up and model loading. Measured on the reference PC: 0.29-0.31 s for a 3.4 s sentence
// instead of 2.0-2.6 s with a new whisper-cli process per utterance.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { ClientError } from '../repository.ts';
import { cleanTranscript, mergeTranscript, pcm16Wav, splitWindows } from '../../../../packages/voice/src/transcript.ts';

export type Resident = {
  transcribe: (samples: Int16Array, signal: AbortSignal) => Promise<string>;
  alive: () => boolean;
  close: () => Promise<void>;
};

async function freePort() {
  return new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(Error('No port'))));
    });
  });
}

export async function startWhisperServer(options: {
  exe: string;
  cwd: string;
  model: string;
  threads: number;
  audioContext?: number;
  startTimeoutMs?: number;
}): Promise<Resident> {
  const port = await freePort();
  // The server itself has no sign-in and answers any web page that finds its port. Every route (inference, and
  // /load, which can stop it or open another file) therefore sits under a random path only this process knows.
  const secret = '/' + randomBytes(24).toString('hex');
  const base = 'http://127.0.0.1:' + port + secret;
  const child = spawn(
    options.exe,
    [
      '-m', options.model,
      '-t', String(options.threads),
      '-ac', String(options.audioContext ?? 512),
      '-nt',
      '-l', 'en',
      '--host', '127.0.0.1',
      '--port', String(port),
      '--request-path', secret,
    ],
    { cwd: options.cwd, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let running = true;
  child.stderr?.resume(); // Drain diagnostics so the pipe never blocks. Nothing is logged.
  child.once('exit', () => {
    running = false;
  });
  child.once('error', () => {
    running = false;
  });
  const deadline = Date.now() + (options.startTimeoutMs ?? 20000);
  for (;;) {
    if (!running) throw Error('Resident recognizer exited during start-up.');
    try {
      const r = await fetch(base + '/', { signal: AbortSignal.timeout(1000) });
      if (r.ok) break;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) {
      child.kill();
      throw Error('Resident recognizer did not start in time.');
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  // The server decodes one request at a time. Queue here so a long wait never looks like a failure.
  let tail: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  async function inference(samples: Int16Array, signal: AbortSignal) {
    const form = new FormData();
    form.append('file', new Blob([pcm16Wav(samples) as BlobPart], { type: 'audio/wav' }), 'speech.wav');
    form.append('response_format', 'text');
    form.append('temperature', '0');
    const r = await fetch(base + '/inference', {
      method: 'POST',
      body: form,
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    });
    if (!r.ok) throw Error('Resident recognizer returned HTTP ' + r.status);
    return cleanTranscript(await r.text());
  }
  async function transcribe(samples: Int16Array, signal: AbortSignal) {
    if (!running) throw Error('Resident recognizer is not running.');
    if (waiting >= 4) throw new ClientError('Still listening to your last sentence. Try again in a moment.', 429);
    waiting++;
    const job = tail.then(async () => {
      signal.throwIfAborted();
      let text = '';
      // Speech longer than the reduced context is split with a short overlap, then joined.
      for (const [start, end] of splitWindows(samples.length)) {
        signal.throwIfAborted();
        text = mergeTranscript(text, await inference(samples.subarray(start, end), signal));
      }
      return text;
    });
    tail = job.catch(() => {});
    try {
      return await job;
    } finally {
      waiting--;
    }
  }
  return {
    transcribe,
    alive: () => running,
    close: async () => {
      if (!running) return;
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
    },
  };
}
