import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import type { LessonSession, PlaybackCheckpoint } from '@living-canvas/protocol';

type Fixture = { visualStory: boolean; stats: { starts: number; complete: number; audioRequests: string[] }; sessions: LessonSession[]; checkpoints: Record<string, PlaybackCheckpoint> };
const state = (app: ElectronApplication) => app.evaluate(() => (globalThis as typeof globalThis & { __atlasFixture: Fixture }).__atlasFixture);
async function open(directory: string) {
  const app = await electron.launch({ args: [join(process.cwd(), 'tests/fixtures/learning-shell.mjs')], env: { ...process.env, ATLAS_FIXTURE_ROOT: directory } });
  const page = await app.firstWindow();
  await page.addInitScript(() => {
    const proof = { starts: 0, ended: 0, nonzeroBuffers: 0 }; (window as any).__storyPcmProof = proof;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      proof.starts++; if (this.buffer?.getChannelData(0).some(sample => sample !== 0)) proof.nonzeroBuffers++;
      this.addEventListener('ended', () => { proof.ended++; }, { once: true }); return Reflect.apply(start, this, args);
    };
  });
  await page.reload(); await expect(page.getByRole('button', { name: 'Canvas Atlas home' })).toBeVisible();
  return { app, page };
}
async function close(app: ElectronApplication) {
  const page = app.windows()[0];
  await Promise.all([page.waitForEvent('close', { timeout: 15000 }), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close())]); await app.close();
}
const proof = (page: Page) => page.evaluate(() => (window as any).__storyPcmProof as { starts: number; ended: number; nonzeroBuffers: number });
const logicalCamera = (page: Page) => page.evaluate(() => {
  const stage = document.querySelector('.canvas-stage') as HTMLElement, marker = document.querySelector('.equations-layer > div') as HTMLElement;
  const scale = Math.min(stage.clientWidth / 960, stage.clientHeight / 540), zoom = parseFloat(marker.style.fontSize) / 20 / scale;
  return { x: (parseFloat(marker.style.left) - (stage.clientWidth - 960 * scale) / 2) / scale - 360 * zoom, y: (parseFloat(marker.style.top) - (stage.clientHeight - 540 * scale) / 2) / scale - 190 * zoom, zoom };
});

test('synthetic narrated story retains paused focus, breadcrumbs and answer evidence through native reopen', async () => {
  test.setTimeout(180000);
  const root = resolve('.test-tmp/visual-story'); await mkdir(root, { recursive: true }); const directory = await mkdtemp(join(root, 'native-'));
  let app: ElectronApplication | undefined;
  try {
    const first = await open(directory); app = first.app;
    await app.evaluate(() => { (globalThis as any).__atlasFixture.visualStory = true; });
    await first.page.getByRole('button', { name: /Start learning/ }).click(); await first.page.getByLabel('What would you like to learn today?').fill('Synthetic visual story fixture');
    await first.page.getByRole('button', { name: 'Create roadmap' }).click();
    expect((await state(app)).stats.starts).toBe(0); expect((await state(app)).stats.audioRequests.some(text => text.startsWith('Synthetic fixture:'))).toBe(false);
    await first.page.getByRole('button', { name: 'Start Teaching' }).first().click();
    await expect.poll(async () => (await state(app!)).checkpoints['session-1']?.completedChunkIds, { timeout: 15000, intervals: [50, 100] }).toEqual(['fixture-plant']);
    await first.page.waitForTimeout(350); await first.page.getByRole('button', { name: 'Pause teaching' }).press('Enter');
    const paused = (await state(app)).checkpoints['session-1'];
    expect(paused.cursor.chunkId).toBe('fixture-leaf-focus'); expect(paused.cursor.offsetSeconds).toBeGreaterThan(0); expect(paused.receipt).toBeUndefined();
    expect((await state(app)).stats.complete).toBe(0); await expect(first.page.getByRole('region', { name: 'Understanding evidence' })).toHaveCount(0);
    expect((await proof(first.page)).nonzeroBuffers).toBeGreaterThan(0); expect((await proof(first.page)).ended).toBeGreaterThan(0);
    await first.page.getByRole('button', { name: 'Add your note' }).click(); await first.page.getByRole('button', { name: /^Save(?: edits)?$/ }).click();
    await expect.poll(async () => (await state(app!)).sessions[0].scene.some(entity => entity.semanticRole === 'learner-note')).toBe(true);
    const note = (await state(app)).sessions[0].scene.find(entity => entity.semanticRole === 'learner-note');
    const pausedCamera = await logicalCamera(first.page); expect(pausedCamera.zoom).toBeGreaterThan(1);
    await first.page.screenshot({ path: join(root, 'synthetic-paused-focus.png') }); await close(app); app = undefined;
    const saved = JSON.parse(await readFile(join(directory, 'state.json'), 'utf8')) as Fixture;
    expect(saved.visualStory).toBe(true); expect(saved.checkpoints['session-1'].completedChunkIds).toEqual(['fixture-plant']);
    const resumed = await open(directory); app = resumed.app;
    await resumed.page.getByRole('button', { name: /Synthetic visual story fixture/ }).first().click();
    await expect(resumed.page.getByRole('button', { name: 'Resume teaching' })).toBeEnabled();
    expect((await state(app)).sessions[0].scene.find(entity => entity.id === note?.id)).toEqual(note);
    await expect.poll(async () => (await logicalCamera(resumed.page)).zoom).toBeCloseTo(pausedCamera.zoom, 4);
    const restoredCamera = await logicalCamera(resumed.page);
    // Browser CSS serialization rounds the marker's scaled coordinates. Bound
    // that measurement error to one hundredth of a logical pixel.
    expect(Math.abs(restoredCamera.x - pausedCamera.x)).toBeLessThan(.01); expect(Math.abs(restoredCamera.y - pausedCamera.y)).toBeLessThan(.01); expect((await proof(resumed.page)).starts).toBe(0);
    await resumed.page.screenshot({ path: join(root, 'synthetic-reopened-paused-camera.png') });
    await resumed.page.getByRole('button', { name: 'Resume teaching' }).click();
    await expect.poll(async () => (await state(app!)).stats.complete, { timeout: 15000 }).toBe(1);
    const receipt = (await state(app)).checkpoints['session-1'].receipt;
    expect(receipt).toMatchObject({ audioResult: 'completed', visualComplete: true, completedChunkIds: ['fixture-plant', 'fixture-leaf-focus'] });
    await expect(resumed.page.getByRole('navigation', { name: 'Visual journey' }).getByRole('button', { name: 'Plant · synthetic fixture', exact: true })).toBeVisible();
    await resumed.page.getByRole('button', { name: 'Replay', exact: true }).click();
    await expect(resumed.page.getByRole('group', { name: 'Teaching playback' }).getByText('Teaching step heard')).toBeVisible({ timeout: 15000 });
    expect((await state(app)).stats.complete).toBe(1); expect((await state(app)).sessions[0].understanding ?? []).toEqual([]);
    await expect(resumed.page.getByRole('region', { name: 'Understanding evidence' })).toHaveCount(0);
    await resumed.page.getByLabel('Your answer', { exact: true }).fill('Water supplies the oxygen released.'); await resumed.page.getByRole('button', { name: 'Share answer', exact: true }).click();
    await expect(resumed.page.getByRole('region', { name: 'Understanding evidence' })).toContainText('Synthetic fixture assessment');
    await expect.poll(async () => (await state(app!)).stats.complete, { timeout: 15000 }).toBe(2);
    await writeFile(join(root, 'synthetic-before-breadcrumb-proof.json'), JSON.stringify({ fixture: await state(app), breadcrumbs: await resumed.page.getByRole('navigation', { name: 'Visual journey' }).innerText() }, null, 2));
    await resumed.page.screenshot({ path: join(root, 'synthetic-leaf-assessment.png') });
    await expect(resumed.page.getByRole('navigation', { name: 'Visual journey' }).getByRole('button')).toHaveCount(2);
    const beforeBrowse = await state(app), beforePcm = await proof(resumed.page);
    await resumed.page.getByRole('navigation', { name: 'Visual journey' }).getByRole('button', { name: 'Plant · synthetic fixture', exact: true }).click();
    await expect(resumed.page.getByRole('button', { name: 'Resume teaching' })).toBeEnabled();
    const afterBrowse = await state(app); expect(afterBrowse.stats.complete).toBe(beforeBrowse.stats.complete); expect(afterBrowse.sessions[0].learningProgress).toEqual(beforeBrowse.sessions[0].learningProgress); expect(afterBrowse.sessions[0].understanding).toEqual(beforeBrowse.sessions[0].understanding); expect((await proof(resumed.page)).starts).toBe(beforePcm.starts);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1000, 760));
    await expect.poll(() => resumed.page.evaluate(() => innerWidth)).toBeLessThanOrEqual(1000);
    await resumed.page.screenshot({ path: join(root, 'synthetic-breadcrumb-resized.png') });
    await writeFile(join(root, 'synthetic-proof.json'), JSON.stringify({ label: 'Synthetic renderer fixture; not provider or learning accuracy evidence', paused, receipt, pcm: await proof(resumed.page), completionsBeforeBrowse: beforeBrowse.stats.complete, completionsAfterBrowse: afterBrowse.stats.complete, note }, null, 2));
    await close(app); app = undefined;
    const final = await open(directory); app = final.app; await final.page.getByRole('button', { name: /Synthetic visual story fixture/ }).first().click();
    await expect(final.page.getByRole('navigation', { name: 'Visual journey' }).getByRole('button')).toHaveCount(2); await expect(final.page.getByRole('region', { name: 'Understanding evidence' })).toContainText('Answered correctly');
    expect((await state(app)).stats.complete).toBe(2); expect((await proof(final.page)).starts).toBe(0);
    await final.page.screenshot({ path: join(root, 'synthetic-reopened-evidence.png') }); await close(app); app = undefined;
  } finally {
    if (app) await close(app); const target = resolve(directory); if (target.startsWith(root + sep)) await rm(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
