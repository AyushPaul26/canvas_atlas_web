import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { keepFullSpeed } from '../src/power.ts';

test('a narration worker can be exempted from Windows power throttling, and bad input is refused', async (t) => {
  assert.equal(await keepFullSpeed(-1), false);
  assert.equal(await keepFullSpeed(1.5), false);
  if (process.platform !== 'win32') return t.skip('Power throttling exists only on Windows.');
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { windowsHide: true, stdio: 'ignore' });
  t.after(() => child.kill());
  assert.equal(await keepFullSpeed(child.pid!), true);
});
