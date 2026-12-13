import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { readFile, stat, mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { validateRecognitionWav } from '../../../../packages/voice/src/recognition.ts';
import { runLocalProcess } from '../../../desktop/src/main/voice/process.ts';
import { ClientError } from '../repository.ts';

type Asset = { filename: string; bytes: number; sha256: string };
export async function loadRecognizer() {
  if (process.platform !== 'win32' || process.arch !== 'x64' || !process.env.APPDATA) return;
  const manifest = JSON.parse(
    await readFile(new URL('../../../../resources/models/manifest.json', import.meta.url), 'utf8'),
  ) as { engine: { files: Asset[]; version: string }; models: Asset[] };
  const home = join(process.env.APPDATA, 'living-canvas', 'voice');
  const runtime = join(home, 'whisper-runtime-v' + manifest.engine.version);
  const model = manifest.models.find((m) => m.filename === 'ggml-base.en.bin');
  if (!model) return;
  for (const file of [...manifest.engine.files, model]) {
    const path = join(file === model ? home : runtime, file.filename);
    if (
      (await stat(path)).size !== file.bytes ||
      createHash('sha256')
        .update(await readFile(path))
        .digest('hex') !== file.sha256
    )
      return;
  }
  let busy = false;
  return async (input: Buffer, signal: AbortSignal) => {
    if (busy) throw new ClientError('Already listening. Try again in a moment.', 429);
    try {
      const { samples } = validateRecognitionWav(input);
      if (!samples.some((s) => Math.abs(s) > 0.006)) throw Error();
    } catch {
      throw new ClientError('No clear sound detected. Try speaking again.', 400);
    }
    busy = true;
    let dir: string | undefined;
    try {
      dir = await mkdtemp(join(tmpdir(), 'canvas-atlas-audio-'));
      const path = join(dir, 'speech.wav');
      await writeFile(path, input, { flag: 'wx', mode: 0o600 });
      const result = await runLocalProcess(
        join(runtime, 'whisper-cli.exe'),
        ['-m', join(home, model.filename), '-nt', '-np', '-l', 'en', '-t', '4', '-f', path],
        { cwd: runtime, signal, timeoutMs: 40000, maxOutputBytes: 16000 },
      );
      const text = result.stdout.trim().replace(/\s+/g, ' ').slice(0, 500);
      if (!text || /^\[.*\]$/.test(text)) throw Error();
      return { text };
    } catch {
      throw new ClientError('Could not hear the words clearly. Record again or type them.', 422);
    } finally {
      busy = false;
      if (dir) {
        await unlink(join(dir, 'speech.wav')).catch(() => {});
        await rmdir(dir).catch(() => {});
      }
    }
  };
}
