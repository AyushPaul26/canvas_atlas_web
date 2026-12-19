import { createHash } from 'node:crypto';
import { availableParallelism, tmpdir } from 'node:os';
import { readFile, stat, mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { validateRecognitionWav } from '../../../../packages/voice/src/recognition.ts';
import {
  MAX_WINDOW_SECONDS,
  RECOGNITION_RATE,
  cleanTranscript,
  floatToPcm16,
  pcm16Wav,
  peakLevel,
} from '../../../../packages/voice/src/transcript.ts';
import { runLocalProcess } from '../../../desktop/src/main/voice/process.ts';
import { ClientError } from '../repository.ts';
import { startWhisperServer, type Resident } from './whisper-server.ts';

type Asset = { filename: string; bytes: number; sha256: string };
export type Recognition = { text: string; ms: number; resident: boolean };
/** Called with a 16 kHz WAV for push-to-talk, or `pcm()` with raw samples for continuous voice. */
export type Recognizer = ((input: Buffer, signal: AbortSignal) => Promise<{ text: string }>) & {
  pcm: (samples: Int16Array, signal: AbortSignal) => Promise<Recognition>;
  resident: () => boolean;
  close: () => Promise<void>;
};

async function verified(path: string, file: Asset) {
  if ((await stat(path)).size !== file.bytes) return false;
  return createHash('sha256').update(await readFile(path)).digest('hex') === file.sha256;
}

export async function loadRecognizer(options: { resident?: boolean } = {}): Promise<Recognizer | undefined> {
  if (process.platform !== 'win32' || process.arch !== 'x64' || !process.env.APPDATA) return;
  const manifest = JSON.parse(
    await readFile(new URL('../../../../resources/models/manifest.json', import.meta.url), 'utf8'),
  ) as { engine: { files: Asset[]; version: string; server?: Asset }; models: Asset[] };
  const home = join(process.env.APPDATA, 'living-canvas', 'voice');
  const runtime = join(home, 'whisper-runtime-v' + manifest.engine.version);
  const model = manifest.models.find((m) => m.filename === 'ggml-base.en.bin');
  if (!model) return;
  for (const file of [...manifest.engine.files, model])
    if (!(await verified(join(file === model ? home : runtime, file.filename), file))) return;
  const modelPath = join(home, model.filename);
  // Leave CPU for narration and the browser: half the logical cores, between 2 and 8.
  const threads = Math.max(2, Math.min(8, Math.floor(availableParallelism() / 2)));

  // Prefer a resident server prepared with `npm run prepare:voice-server`. Its file is pinned in the manifest.
  let server: Resident | undefined;
  let startResident: (() => Promise<Resident | undefined>) | undefined;
  const serverFile = manifest.engine.server;
  if (options.resident !== false && serverFile) {
    const exe = join(runtime, serverFile.filename);
    if (await verified(exe, serverFile).catch(() => false)) {
      startResident = () =>
        startWhisperServer({ exe, cwd: runtime, model: modelPath, threads }).catch(() => undefined);
      server = await startResident();
    }
  }
  // If the resident server stops (a crash), it is started again in the background while the slower per-utterance
  // path answers: at most once every 30 seconds and 5 times, so a server that cannot run is left alone.
  let restarting = false,
    restarts = 0,
    lastRestart = 0,
    closed = false;
  function revive() {
    if (!startResident || closed || restarting || server?.alive()) return;
    if (restarts >= 5 || Date.now() - lastRestart < 30000) return;
    restarting = true;
    restarts++;
    lastRestart = Date.now();
    console.warn('Canvas Atlas: restarting the speech recognizer.');
    void startResident()
      .then(async (next) => {
        if (closed) await next?.close();
        else if (next) server = next;
      })
      .finally(() => {
        restarting = false;
      });
  }

  // Fallback: one whisper-cli process per utterance, serialized.
  let cliTail: Promise<unknown> = Promise.resolve();
  let cliWaiting = 0;
  async function cli(samples: Int16Array, signal: AbortSignal) {
    if (cliWaiting >= 2) throw new ClientError('Already listening. Try again in a moment.', 429);
    cliWaiting++;
    const job = cliTail.then(async () => {
      signal.throwIfAborted();
      let dir: string | undefined;
      try {
        dir = await mkdtemp(join(tmpdir(), 'canvas-atlas-audio-'));
        const path = join(dir, 'speech.wav');
        await writeFile(path, pcm16Wav(samples), { flag: 'wx', mode: 0o600 });
        // A reduced audio context is several times faster and covers about 10 s. Longer audio uses the full window.
        const reduced = samples.length / RECOGNITION_RATE <= MAX_WINDOW_SECONDS + 0.5 ? ['-ac', '512'] : [];
        const result = await runLocalProcess(
          join(runtime, 'whisper-cli.exe'),
          ['-m', modelPath, '-nt', '-np', '-l', 'en', '-t', String(threads), ...reduced, '-f', path],
          { cwd: runtime, signal, timeoutMs: 40000, maxOutputBytes: 16000 },
        );
        return cleanTranscript(result.stdout);
      } catch (e) {
        if (signal.aborted) throw e;
        throw new ClientError('Could not hear the words clearly. Record again or type them.', 422);
      } finally {
        if (dir) {
          await unlink(join(dir, 'speech.wav')).catch(() => {});
          await rmdir(dir).catch(() => {});
        }
      }
    });
    cliTail = job.catch(() => {});
    try {
      return await job;
    } finally {
      cliWaiting--;
    }
  }

  async function pcm(samples: Int16Array, signal: AbortSignal): Promise<Recognition> {
    if (samples.length < RECOGNITION_RATE / 10 || samples.length > RECOGNITION_RATE * 30)
      throw new ClientError('Speech must last between 0.1 and 30 seconds.', 400);
    if (peakLevel(samples) < 0.006) throw new ClientError('No clear sound detected. Try speaking again.', 400);
    const started = performance.now();
    if (server?.alive()) {
      try {
        const text = await server.transcribe(samples, signal);
        return { text, ms: Math.round(performance.now() - started), resident: true };
      } catch (e) {
        if (signal.aborted || e instanceof ClientError) throw e;
        // The resident server failed. The per-utterance path still works.
      }
    }
    revive();
    const text = await cli(samples, signal);
    return { text, ms: Math.round(performance.now() - started), resident: false };
  }

  const recognize = (async (input: Buffer, signal: AbortSignal) => {
    let samples: Int16Array;
    try {
      samples = floatToPcm16(validateRecognitionWav(input).samples);
    } catch {
      throw new ClientError('No clear sound detected. Try speaking again.', 400);
    }
    const { text } = await pcm(samples, signal);
    if (!text) throw new ClientError('Could not hear the words clearly. Record again or type them.', 422);
    return { text };
  }) as Recognizer;
  recognize.pcm = pcm;
  recognize.resident = () => !!server?.alive();
  recognize.close = async () => {
    closed = true;
    await server?.close();
  };
  return recognize;
}
