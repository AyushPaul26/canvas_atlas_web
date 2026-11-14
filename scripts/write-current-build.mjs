import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Run only after electron-builder succeeds. The resolver owns the same version,
// release-path and byte verification used at launch; no historical scan occurs.
const args = process.argv.slice(2);
let root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let relativeExe = 'release/win-unpacked/Canvas Atlas.exe';
let temporary;
try {
  for (let index = 0; index < args.length; index += 2) {
    if (!args[index + 1] || !['--root', '--relative-exe'].includes(args[index])) throw new Error('Use --root <project> and --relative-exe <release/.../win-unpacked/Canvas Atlas.exe>.');
    if (args[index] === '--root') root = resolve(args[index + 1]);
    else relativeExe = args[index + 1];
  }
  const script = fileURLToPath(new URL('./resolve-current-build.ps1', import.meta.url));
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-ProjectRoot', root, '-InspectPackagedTarget', '-RelativeExe', relativeExe], { encoding: 'utf8', windowsHide: true });
  if (result.error || result.status !== 0) throw new Error(result.error?.message ?? result.stderr.trim() ?? 'Packaged verification failed.');
  const manifest = JSON.parse(result.stdout.replace(/^\uFEFF/, '').trim());
  const destination = resolve(root, 'release/current-build.json');
  mkdirSync(dirname(destination), { recursive: true });
  temporary = `${destination}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
  renameSync(temporary, destination);
  temporary = undefined;
  console.log(`Verified Canvas Atlas ${manifest.version}: ${manifest.relativeExe}`);
} catch (cause) {
  if (temporary) rmSync(temporary, { force: true });
  console.error(cause instanceof Error ? cause.message : 'Could not verify packaged Canvas Atlas.');
  process.exitCode = 1;
}
