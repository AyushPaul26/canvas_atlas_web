import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NeuralTtsWorker } from '../../desktop/src/main/voice/neural-tts.ts';
import type { Voice } from '../../../packages/protocol/src/classroom.ts';
import { ClientError } from './repository.ts';
import { keepFullSpeed } from './power.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const folder = 'kokoro-multi-lang-v1_0';
export async function loadKokoro() {
  const options = [
    process.env.ATLAS_KOKORO_DIR,
    join(root, 'private', 'voices', folder),
    process.env.APPDATA && join(process.env.APPDATA, 'living-canvas', 'voice', folder),
  ];
  const directory = options.find((file) => file && existsSync(join(file, 'model.onnx')));
  if (!directory) return;
  // The web and desktop editions use the same pinned model and file hashes.
  const manifest = JSON.parse(await readFile(join(root, 'resources/models/kokoro-files.json'), 'utf8')) as {
    path: string;
    bytes: number;
    sha256: string;
  }[];
  for (const file of manifest) {
    const path = resolve(directory, file.path);
    if (!path.startsWith(resolve(directory) + sep)) throw Error('Wrong voice path');
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size !== file.bytes) throw Error('Incomplete voice model');
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    if (hash.digest('hex') !== file.sha256) throw Error('Voice file integrity error');
  }
  const worker = new NeuralTtsWorker({
    workerPath: join(root, 'resources/voice/kokoro-worker.cjs'),
    modelDirectory: directory,
    addonPath: createRequire(import.meta.url).resolve('sherpa-onnx-node'),
    threads: 4,
    // Without this, Windows power throttling made each sentence take about 8 s instead of about 1.2 s.
    onSpawn: (pid) => {
      void keepFullSpeed(pid).then((ok) => {
        if (!ok) console.warn('Could not exempt the narration worker from Windows power throttling.');
      });
    },
  });
  // Serialize synthesis on one resident model. Cancelling a queued phrase never kills another student's speech.
  let tail = Promise.resolve();
  let waiting = 0;
  return {
    async audio(text: string, speaker: Voice['speaker'], signal: AbortSignal) {
      if (waiting >= 7) throw new ClientError('The teacher is still preparing audio. Try again in a moment.', 429);
      waiting++;
      const job = tail.then(async () => {
        signal.throwIfAborted();
        const { samples, sampleRate } = await worker.synthesize(text, undefined, speaker);
        signal.throwIfAborted();
        return wav16(samples, sampleRate);
      });
      tail = job.then(
        () => {},
        () => {},
      );
      try {
        return await job;
      } finally {
        waiting--;
      }
    },
    prepare: () => worker.prepare(),
    close: () => worker.dispose(),
  };
}

export function wav16(samples: Float32Array, sampleRate: number) {
  const n = samples.length * 2;
  const raw = Buffer.alloc(44 + n);
  raw.write('RIFF', 0);
  raw.writeUInt32LE(36 + n, 4);
  raw.write('WAVEfmt ', 8);
  raw.writeUInt32LE(16, 16);
  raw.writeUInt16LE(1, 20);
  raw.writeUInt16LE(1, 22);
  raw.writeUInt32LE(sampleRate, 24);
  raw.writeUInt32LE(sampleRate * 2, 28);
  raw.writeUInt16LE(2, 32);
  raw.writeUInt16LE(16, 34);
  raw.write('data', 36);
  raw.writeUInt32LE(n, 40);
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  if (!Number.isFinite(peak) || peak < 0.0001)
    throw new ClientError('The teacher returned silent audio. Try another voice.', 502);
  const gain = Math.min(1.6, 0.94 / peak);
  samples.forEach((x, i) => raw.writeInt16LE(Math.round(x * gain * 32767), 44 + i * 2));
  return raw;
}
