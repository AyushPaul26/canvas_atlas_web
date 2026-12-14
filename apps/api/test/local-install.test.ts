import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installation } from '../src/local-auth.ts';
import { hash } from '../src/repository.ts';

// Audit A1: a registration cookie whose record is gone (folder moved, re-cloned or cleaned) used to make every
// request fail with 500 until the browser's cookies were cleared.
test('a missing or unreadable registration record reads as unregistered instead of failing', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-install-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const install = await installation(dir);
  assert.equal(await install.read('registration-from-an-old-cookie'), undefined);
  await writeFile(join(dir, hash('corrupt') + '.json'), '{ not json');
  assert.equal(await install.read('corrupt'), undefined);
  const record = { client: 'oaiapp_test', owner: 'owner', welcomed: true };
  await install.write('saved', record);
  assert.deepEqual(await install.read('saved'), record);
});
