import { expect, test, type Page } from '@playwright/test';
import { lesson, teach } from './scene-helpers';

// The visual library in the browser: the subject chosen first, a roadmap that shows what each step will bring, a model
// the tutor directs by voice, a map with its timeline, a chart, a maths lab, and the Visual lab without a lesson.
const shot = async (page: Page, name: string) => {
  if (process.env.ATLAS_SHOTS) await page.screenshot({ path: process.env.ATLAS_SHOTS + '/' + name + '.png' });
};
// The models need a real graphics card to keep time with the voice; the bare headless shell draws in software.
test.use({
  launchOptions: {
    executablePath: process.env.ATLAS_CHROMIUM || process.env.ATLAS_CHROMIUM_FULL || undefined,
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-proxy-server'],
  },
});
const ready = (page: Page) => expect(page.locator('.studio-canvas[data-ready]')).toBeVisible({ timeout: 90000 });
const label = (page: Page, part: string) => page.locator('.studio-label[data-part="' + part + '"]');

test('subject first: the plan is asked for with it, the roadmap shows the visuals, and the heart is taught by voice', async ({ page }) => {
  test.setTimeout(240000);
  const reply = lesson(
    ['Blood comes back from the body into the right atrium.', 'Now we open the heart, and the left ventricle pushes hard.'],
    { objects: [], model: { name: 'heart' }, actions: [{ do: 'set', target: 'inside', value: 1, cue: 1 }], controls: [] },
  );
  const { server, turns } = await teach(page, reply, 'How does blood move through the heart?', {
    choose: 'Science',
    area: 'science',
    visuals: ['heart', 'lungs', 'chart'],
  });
  try {
    expect(turns[0].context).toMatch(/^\{"area":"science"/);
    await ready(page);
    await expect(label(page, 'right-atrium')).toHaveClass(/lit/, { timeout: 30000 });
    await shot(page, 'heart-1');
    await expect(label(page, 'left-ventricle')).toHaveClass(/lit/, { timeout: 40000 });
    await expect.poll(() => page.getByRole('slider', { name: /Look inside/ }).inputValue(), { timeout: 30000 }).toBe('1');
    await shot(page, 'heart-2');
    expect(turns[1].context).toMatch(/^\{"richBoard":true,"area":"science"/);
    // A part opens its card, and the student can ask about it.
    await label(page, 'aorta').dispatchEvent('click');
    await expect(page.locator('.visual-card')).toContainText('Aorta');
    await page.getByRole('button', { name: 'Ask about this' }).click();
    await page.goBack();
    await expect(page.locator('.visual-chip')).toHaveText(['The beating heart', 'Breathing lungs', 'Chart']);
    await ready(page);
    await shot(page, 'roadmap');
  } finally {
    await server.close();
  }
});

test('a story on a map: places arrive as they are named, and an event leads to its place', async ({ page }) => {
  test.setTimeout(240000);
  const reply = lesson(['In 1919 troops fired on a crowd in Amritsar.', 'Then the Salt March reached the sea at Dandi.'], {
    objects: [],
    controls: [],
    actions: [],
    map: {
      region: 'india',
      places: [
        { id: 'amritsar', label: 'Amritsar', at: [74.87, 31.63], kind: 'event' },
        { id: 'dandi', label: 'Dandi', at: [72.79, 20.89], kind: 'event', note: 'Salt was made on this beach.' },
      ],
      routes: [{ id: 'march', label: 'Salt March', points: [[72.58, 23.06], [73, 21.7], [72.79, 20.89]], tone: 'gold' }],
      areas: [{ id: 'india', label: 'India', countries: ['IND'], tone: 'gold' }],
    },
    timeline: {
      events: [
        { id: 'massacre', label: 'Jallianwala Bagh', when: '1919', year: 1919, place: 'amritsar' },
        { id: 'salt', label: 'Salt March', when: '1930', year: 1930, place: 'dandi', note: 'About 385 km in 24 days.' },
      ],
    },
  });
  const { server } = await teach(page, reply, 'How did India win independence?', { area: 'social', visuals: ['map', 'timeline', 'chart'] });
  try {
    await ready(page);
    await expect(label(page, 'amritsar')).toBeVisible({ timeout: 30000 });
    await expect(label(page, 'dandi')).toBeVisible({ timeout: 30000 });
    await shot(page, 'story-1');
    const event = page.locator('[data-event="salt"] button');
    await expect(event).toBeEnabled({ timeout: 30000 });
    await event.click();
    await expect(page.locator('.visual-card')).toContainText('About 385 km');
    await expect(label(page, 'dandi')).toHaveClass(/lit/);
    await shot(page, 'story-2');
  } finally {
    await server.close();
  }
});

test('the Visual lab opens every kind of visual without a lesson', async ({ page }) => {
  test.setTimeout(240000);
  const { server, url } = await teach(page, lesson(['Hello.'], { objects: [], model: { name: 'derivative' } }), 'Derivatives');
  const faults: string[] = [];
  page.on('pageerror', (e) => faults.push(e.message));
  try {
    await expect(page.locator('.lab-paper')).toBeVisible({ timeout: 30000 });
    await shot(page, 'derivative');
    await page.goto('about:blank');
    await page.goto(url + 'teach/?visual=pythagoras#visuals');
    const move = page.getByRole('slider', { name: /Move the pieces/ });
    await move.fill('1');
    await expect(page.locator('.lab-paper')).toContainText('b²');
    await page.getByRole('radio', { name: 'Social studies' }).click();
    await page.getByRole('button', { name: 'India’s growing population' }).click();
    await page.getByRole('button', { name: /^2011/ }).hover();
    await expect(page.locator('.chart-tip')).toContainText('2011');
    await page.getByRole('button', { name: 'Table' }).click();
    await expect(page.getByRole('cell', { name: '1,211' })).toBeVisible();
    await page.getByRole('radio', { name: 'Science' }).click();
    await page.getByRole('button', { name: 'Molecules in 3D' }).click();
    await ready(page);
    await page.getByRole('button', { name: 'Take the tour' }).click();
    await expect(page.locator('.studio-label.lit')).toHaveCount(1);
    await page.getByRole('button', { name: /Learn this with Atlas/ }).click();
    await expect(page.getByRole('textbox', { name: 'What do you want to learn?' })).toHaveValue('Molecules in 3D');
    await expect(page.getByRole('radio', { name: /Science/ })).toBeChecked();
    expect(faults).toEqual([]);
  } finally {
    await server.close();
  }
});
