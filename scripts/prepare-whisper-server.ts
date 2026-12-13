// One-time, explicit set-up for continuous voice on Windows: copy whisper-server.exe out of the
// whisper.cpp archive the desktop installer already downloaded and verified. Nothing is downloaded.
// The archive and the extracted file must both match the hashes pinned in resources/models/manifest.json.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

type Asset = { filename: string; bytes: number; sha256: string; archiveEntry?: string };
const manifest = JSON.parse(await readFile(new URL('../resources/models/manifest.json', import.meta.url), 'utf8')) as {
  engine: { version: string; archive: { filename: string; sha256: string }; server?: Asset };
};
const server = manifest.engine.server;
if (process.platform !== 'win32' || !process.env.APPDATA) throw Error('The resident recognizer is prepared on Windows only.');
if (!server?.archiveEntry) throw Error('The manifest does not pin a resident recognizer.');
const home = join(process.env.APPDATA, 'living-canvas', 'voice');
const archive = join(home, manifest.engine.archive.filename);
const runtime = join(home, 'whisper-runtime-v' + manifest.engine.version);
const target = join(runtime, server.filename);
const sha = async (path: string) => createHash('sha256').update(await readFile(path)).digest('hex');
const matches = async (path: string) => (await stat(path)).size === server.bytes && (await sha(path)) === server.sha256;

if (await matches(target).catch(() => false)) {
  console.log('Resident recognizer already prepared and verified: ' + target);
  process.exit(0);
}
if ((await sha(archive).catch(() => '')) !== manifest.engine.archive.sha256)
  throw Error('The whisper.cpp archive is missing or does not match its pinned hash. Install local speech from the desktop app first.');
await stat(join(runtime, 'whisper.dll')).catch(() => {
  throw Error('The verified whisper runtime is missing. Install local speech from the desktop app first.');
});

const temporary = target + '.partial';
await rm(temporary, { force: true });
// Read one entry with .NET's zip reader. Paths travel in environment variables, never inside the code text.
execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    'Add-Type -AssemblyName System.IO.Compression.FileSystem; ' +
      '$z = [System.IO.Compression.ZipFile]::OpenRead($env:ATLAS_ZIP); try { $e = $z.GetEntry($env:ATLAS_ENTRY); ' +
      'if (-not $e) { exit 3 }; [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $env:ATLAS_OUT, $false) } ' +
      'finally { $z.Dispose() }',
  ],
  {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ATLAS_ZIP: archive, ATLAS_ENTRY: server.archiveEntry, ATLAS_OUT: temporary },
  },
);
if (!(await matches(temporary).catch(() => false))) {
  await rm(temporary, { force: true });
  throw Error('The extracted recognizer does not match its pinned hash. Nothing was installed.');
}
await rename(temporary, target);
console.log('Resident recognizer prepared and verified: ' + target);
