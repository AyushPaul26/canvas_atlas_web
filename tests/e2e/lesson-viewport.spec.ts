import { test, expect, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';

test('an active diagram fits above teaching controls at a scaled desktop viewport', async () => {
  const root = join(process.cwd(), '.test-tmp/lesson-viewport');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(join(root, 'native-'));
  const app = await electron.launch({ args: [join(process.cwd(), 'tests/fixtures/learning-shell.mjs')], env: { ...process.env, ATLAS_FIXTURE_ROOT: directory } });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole('button', { name: 'Canvas Atlas home' })).toBeVisible();
    await page.setViewportSize({ width: 1426, height: 779 });
    const styles = await readFile(join(process.cwd(), 'apps/desktop/src/renderer/styles.css'), 'utf8');
    await page.addStyleTag({ content: styles.replace(/^@import[^;]+;\s*/gm, '') });
    await app.evaluate(() => { (globalThis as any).__atlasFixture.visualStory = true; });
    await page.getByRole('button', { name: /Start learning/ }).click();
    await page.getByLabel('What would you like to learn today?').fill('Teach me photosynthesis in one compact complete beginner lesson, with a single connected visual story from plant to leaf to chloroplast.');
    await page.getByRole('button', { name: 'Create roadmap' }).click();
    await page.getByRole('button', { name: 'Start Teaching' }).first().click();
    await expect(page.locator('.lesson-body.has-presentation')).toBeVisible();
    await page.getByRole('button', { name: 'Pause teaching' }).click();
    const bounds = async () => page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return { canvasBottom: rect('.canvas-panel').bottom, canvasHeight: rect('.canvas-stage').height, footerTop: rect('.lesson-bottom').top, footerBottom: rect('.lesson-bottom').bottom, body: document.querySelector('.lesson-body')!.scrollHeight, bodyHeight: document.querySelector('.lesson-body')!.clientHeight, viewport: innerHeight };
    });
    await expect.poll(async () => { const value = await bounds(); return value.canvasBottom <= value.footerTop + 1; }).toBe(true);
    expect((await bounds()).canvasHeight).toBeGreaterThanOrEqual(180);
    expect((await bounds()).footerBottom).toBeLessThanOrEqual((await bounds()).viewport);
    await page.screenshot({ path: join(root, 'diagram-fit.png') });
    await page.getByText('Learning roadmap', { exact: true }).click();
    await expect(page.getByRole('region', { name: 'Learning roadmap' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume teaching' })).toBeVisible();
    await page.setViewportSize({ width: 1000, height: 600 });
    await expect.poll(async () => { const value = await bounds(); return value.body > value.bodyHeight; }).toBe(true);
    expect((await bounds()).footerBottom).toBeLessThanOrEqual((await bounds()).viewport);
  } finally { await app.close(); }
});
