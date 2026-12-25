import { test } from './preview';
import { expect, type Page } from '@playwright/test';

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
async function start(page: Page, question: string) {
  await page.goto('/teach/');
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill(question);
  await btn(page, 'Create roadmap').click();
  await expect(page.getByRole('button', { name: 'Edit roadmap' })).toBeVisible();
  await btn(page, 'Start teaching').last().click();
}
async function answer(page: Page, num: string) {
  await page.getByRole('slider', { name: 'Lesson progress' }).press('End');
  await page.getByLabel('Your answer').fill(num);
  await btn(page, 'Check answer').click();
}
test('learn, ask, draw, retry, transfer, print and save with no remote service', async ({ page, baseURL }) => {
  const unexpected: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== baseURL || /^\/(auth|api)\//.test(url.pathname)) {
      unexpected.push(url.pathname);
      return r.abort();
    }
    return r.continue();
  });
  await start(page, 'What does √25 mean?');
  await expect(page.locator('.tile')).toHaveCount(25);
  await btn(page, 'Quick Ask').click();
  await btn(page, 'What is area?').click();
  await expect(page.getByText(/Area tells you/)).toBeVisible();
  await btn(page, 'Back to my work').click();
  await btn(page, 'Draw').click();
  const b = (await page.locator('svg.ink').boundingBox())!;
  await page.mouse.move(b.x + 90, b.y + 100);
  await page.mouse.down();
  await page.mouse.move(b.x + 102, b.y + 160, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.ink polyline')).toHaveCount(1);
  await btn(page, 'Select').click();
  await answer(page, '25');
  await expect(page.locator('.result')).toContainText('With help');
  await btn(page, 'Next step').click();
  await answer(page, '5');
  await expect(page.locator('.result')).toContainText('Correct');
  await btn(page, 'Next step').click();
  await expect(page.locator('.tile')).toHaveCount(36);
  await answer(page, '18');
  await expect(page.getByText(/18 is the length/)).toBeVisible();
  await btn(page, '3 × 12').click();
  await btn(page, '6 × 6').click();
  await expect(page.locator('.tile')).toHaveCount(36);
  await answer(page, '6');
  await btn(page, 'Next step').click();
  await page.getByRole('slider', { name: 'Lesson progress' }).press('End');
  await page.getByLabel('Your answer').fill('7 m');
  await page.getByLabel('Choose a reason').selectOption({ label: '7 × 7 = 49' });
  await btn(page, 'Check answer').click();
  await btn(page, 'Finish lesson').click();
  await expect(page.getByText(/4 of 4 checks complete/)).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.printOnly')).toContainText('7 m');
  expect((await page.pdf()).length).toBeGreaterThan(15000);
  await page.emulateMedia({ media: 'screen' });
  await btn(page, 'Save lesson').click();
  await btn(page, 'Save on this device').click();
  await expect(page.getByText('Progress saved in this browser.')).toBeVisible();
  await page.reload();
  await expect(page.getByText(/4 of 4 checks complete/)).toBeVisible();
  await btn(page, 'Settings').click();
  await btn(page, 'Clear all progress').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear all progress' }).click();
  await btn(page, 'My lessons').click();
  await expect(page.getByText('Your first lesson starts with a question.')).toBeVisible();
  expect(errors).toEqual([]);
  expect(unexpected).toEqual([]);
});
test('small classroom can reopen an edited plan and an explanation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/teach/');
  await page.getByText('Why does √25 equal 5?').click();
  await btn(page, 'Create roadmap').click();
  await btn(page, 'Edit roadmap').click();
  await btn(page, 'Move up Read the square root').click();
  await btn(page, 'Done editing').click();
  await btn(page, 'Start teaching').last().click();
  await expect(page.getByRole('heading', { name: 'Read the square root' })).toBeVisible();
  await btn(page, 'Quick Ask').click();
  await btn(page, 'Explain it another way').click();
  await expect(page.locator('.alternative')).toBeVisible();
  await btn(page, 'Save progress').click();
  // Saving from a lesson first offers a reel or notes ("Before you go").
  await page.getByRole('button', { name: /Just save and exit/ }).click();
  await btn(page, 'Keep in this tab').click();
  await expect(page.getByRole('heading', { name: 'My lessons.' })).toBeVisible();
  await page.locator('.entryLink').click();
  await expect(page.getByRole('heading', { name: 'Read the square root' })).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBeTruthy();
});
test('practice with local source material and view the original', async ({ page }) => {
  await page.goto('/teach/');
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Chlorophyll absorbs sunlight in leaves. Stomata regulate gas exchange in plants.'),
    });
  await btn(page, 'Create roadmap').click();
  await expect(page.getByText('Practice based on your text')).toBeVisible();
  await btn(page, 'Start teaching').last().click();
  await btn(page, 'View source').click();
  await expect(page.locator('.copy')).toContainText('Chlorophyll');
});
test('interactive boards for fractions, equations, graphs and water', async ({ page }) => {
  await start(page, 'fractions');
  await btn(page, 'Fill 2 pieces').click();
  await expect(page.locator('.hand')).toHaveText('2 / 4');
  await start(page, 'algebra');
  await page.getByLabel('Subtract from both sides').press('End');
  await expect(page.locator('.eq')).toContainText('5');
  await start(page, 'slope');
  await page.getByLabel('Slope').press('Home');
  await expect(page.locator('.eq')).toContainText('-3');
  await start(page, 'water cycle');
  await expect(page.getByRole('img', { name: /Evaporation/ })).toBeVisible();
});
test('syllabus topics lead into the classroom and Earth has independent motion controls', async ({ page }) => {
  await page.goto('/teach/');
  await btn(page, 'Syllabus').click();
  await btn(page, 'Use sample syllabus').click();
  await page.getByRole('button', { name: /Square roots.*After Area/ }).click();
  await btn(page, 'Study this').click();
  await expect(page.getByRole('textbox', { name: 'What do you want to learn?' })).toHaveValue('Square roots');
  await btn(page, 'Know your universe').click();
  await btn(page, 'Create roadmap').click();
  await btn(page, 'Start teaching').last().click();
  await btn(page, 'Orbit').click();
  await expect(btn(page, 'Orbit')).toHaveAttribute('aria-pressed', 'false');
  await expect(btn(page, 'Spin')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, '3D view').click();
  await expect(page.locator('.orbitView canvas').or(page.getByText('2D fallback'))).toBeVisible();
});

test('storage denied does not block the sample, replay or review', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Unavailable');
      },
    });
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('Unavailable');
      },
    });
  });
  await start(page, 'square roots');
  for (const result of ['25', '5', '6']) {
    await answer(page, result);
    await btn(page, 'Next step').click();
  }
  await page.getByRole('slider', { name: 'Lesson progress' }).press('End');
  await page.getByLabel('Your answer').fill('7');
  await page.getByLabel('Choose a reason').selectOption({ label: '7 × 7 = 49' });
  await btn(page, 'Check answer').click();
  await btn(page, 'Finish lesson').click();
  await btn(page, '60-second reel').click();
  await expect(page.getByRole('dialog', { name: /^Lesson reel/ })).toBeVisible();
  await btn(page, 'Pause').click();
  await btn(page, 'Close the reel').click();
  await btn(page, 'Save lesson').click();
  await btn(page, 'Save on this device').click();
  await expect(page.getByText(/browser blocked storage/)).toBeVisible();
  await btn(page, 'Keep in this tab').click();
  await expect(page.getByText(/4 of 4 checks complete/)).toBeVisible();
});

test('a chosen crop stays local and unfinished work survives a step change', async ({ page }) => {
  await page.goto('/teach/');
  const jpg = await page.screenshot({ type: 'jpeg' });
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'worksheet.jpg', mimeType: 'image/jpeg', buffer: jpg });
  const area = page.getByAltText('Worksheet to crop');
  await expect(area).toBeVisible();
  const rect = (await area.boundingBox())!;
  await page.mouse.move(rect.x + 25, rect.y + 50);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.6, rect.y + rect.height * 0.7, { steps: 4 });
  await page.mouse.up();
  await btn(page, 'Keep crop').click();
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('√25');
  await btn(page, 'Create roadmap').click();
  await btn(page, 'Start teaching').last().click();
  await btn(page, 'View source').click();
  const photo = page.getByAltText('Attached classwork');
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeLessThan(1000);
  await btn(page, 'Back to my work').click();
  await page.getByRole('slider', { name: 'Lesson progress' }).press('End');
  await page.getByLabel('Your answer').fill('24');
  await btn(page, 'Open Read the square root').click();
  await btn(page, 'Open Build a square').click();
  await expect(page.getByLabel('Your answer')).toHaveValue('24');
  await btn(page, 'Quick Ask').click();
  await page.getByLabel('Ask about this step').fill('5 x 5 = 24');
  await btn(page, 'Send question').click();
  await expect(page.getByText(/Compare your result/)).toBeVisible();
});
test('a text PDF produces a source-backed exercise without a service', async ({ page }) => {
  await page.setContent('<p>Chlorophyll absorbs light in the leaves of plants.</p>');
  const pdf = await page.pdf();
  await page.goto('/teach/');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'plant.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(btn(page, 'Create roadmap')).toBeEnabled({ timeout: 10000 });
  await btn(page, 'Create roadmap').click();
  await expect(page.getByText('Practice based on your text')).toBeVisible();
  await btn(page, 'Start teaching').last().click();
  await btn(page, 'View source').click();
  await expect(page.locator('.copy')).toContainText('Chlorophyll');
});

test('an address that names no page opens the start page, not a blank one', async ({ page }) => {
  for (const hash of ['#constructor', '#toString', '#nowhere']) {
    await page.goto('/teach/' + hash);
    await expect(page.getByRole('textbox', { name: 'What do you want to learn?' })).toBeVisible();
  }
});
