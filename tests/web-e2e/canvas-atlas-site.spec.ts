import {expect, type Page} from '@playwright/test';
import {test} from './preview';
const startLink = (page: Page) => page.getByRole('link', { name: 'Start learning', exact: true });
const stage = (page: Page) => page.locator('[data-orbit-stage]');
const orbitProgress = (page: Page) => page.getByRole('slider', { name: 'Orbit progress' });

test('the opening action leads to the lesson and the lesson links home', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'See what you’re learning.' })).toBeVisible();
  await expect(startLink(page)).toBeInViewport({ ratio: 1 });
  await startLink(page).click();
  await expect(page).toHaveURL(/\/teach\/$/);
  await expect(page.getByRole('heading', { name: 'What did you learn today?' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Canvas Atlas' }).click();
  await expect(page).toHaveURL(url => url.pathname === '/');
});

test('the sample lesson can be opened directly', async ({ page }) => {
  const response = await page.goto('/learn/orbits/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Orbiting Earth' })).toBeVisible();
});

test('the first screen on a narrow viewport fits the primary content', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(startLink(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('a portrait tablet uses the portrait composition', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const poster = page.locator('[data-orbit-poster]');
  await expect.poll(() => poster.evaluate((image: HTMLImageElement) => new URL(image.currentSrc).pathname)).toBe('/media/orbit-poster-portrait.webp');
  await expect(poster).toHaveCSS('opacity', '1');
  await expect(startLink(page)).toBeInViewport({ ratio: 1 });
});

test('scrolling reaches the orbit and diagram chapters and returns to arrival', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const story = page.locator('[data-orbital-story]');
  await expect(story).toHaveAttribute('data-chapter', 'arrival');
  await page.getByRole('link', { name: 'Explore the scene' }).click();
  await expect(story).toHaveAttribute('data-chapter', 'orbit');
  await page.locator('#orbit-diagram').evaluate(element => element.scrollIntoView());
  await expect(story).toHaveAttribute('data-chapter', 'diagram');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(story).toHaveAttribute('data-chapter', 'arrival');
});

test('the landing stays readable when JavaScript is disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('[data-orbit-poster]')).toBeVisible();
    await expect(page.locator('[data-orbit-poster]')).toHaveJSProperty('naturalWidth', 1440);
    await expect(startLink(page)).toBeVisible();
    await startLink(page).click();
    await expect(page.getByRole('heading', { name: 'Orbiting Earth' })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('the landing uses the still when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attributes?: unknown) {
      if (type === 'webgl2' || type === 'webgl') return null;
      return Reflect.apply(original, this, [type, attributes]);
    } as typeof original;
  });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'poster');
  await expect(page.locator('[data-orbit-poster]')).toHaveCSS('opacity', '1');
  await expect(startLink(page)).toBeVisible();
  await page.getByRole('link', { name: 'Explore the scene' }).click();
  await expect(page.getByRole('heading', { name: 'Follow the orbit.' })).toBeInViewport();
  const diagramHeading = page.getByRole('heading', { name: 'Read the diagram.' });
  await diagramHeading.scrollIntoViewIfNeeded();
  await expect(diagramHeading).toBeInViewport();
  await page.getByRole('link', { name: 'Try the orbit lesson' }).click();
  await expect(page.locator('[data-orbit-diagram]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('reduced motion keeps the still and all chapter links usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'poster');
  await expect(page.locator('[data-orbit-poster]')).toBeVisible();
  await page.getByRole('link', { name: 'Explore the scene' }).click();
  await expect(page.getByRole('heading', { name: 'Follow the orbit.' })).toBeInViewport();
  await page.getByRole('link', { name: 'Try the orbit lesson' }).click();
  await expect(page.getByRole('heading', { name: 'Orbiting Earth' })).toBeVisible();
  await expect(page.locator('[data-orbit-diagram]')).toBeVisible();
});

async function hasWebGL(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    if (!context) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  });
}

test('the still stays visible while the map loads and if loading fails', async ({ page }) => {
  test.skip(!(await hasWebGL(page)), 'WebGL 2 required for this asset-failure check');
  let releaseRequest = () => {};
  const requestBlocked = new Promise<void>(resolve => { releaseRequest = resolve; });
  await page.route('**/media/earth-day.webp', async route => {
    await requestBlocked;
    await route.abort();
  });
  try {
    const request = page.waitForRequest('**/media/earth-day.webp');
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await request;
    await expect(stage(page)).toHaveAttribute('data-scene-state', 'loading');
    await expect(page.locator('[data-orbit-poster]')).toHaveCSS('opacity', '1');
  } finally {
    releaseRequest();
  }
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'poster');
  await expect(startLink(page)).toBeVisible();
});

test('the lesson stays reachable when the probe model cannot load', async ({ page }) => {
  test.skip(!(await hasWebGL(page)), 'WebGL 2 required for this model-failure check');
  const model = '**/media/atlas-surveyor.glb';
  await page.route(model, route => route.abort());
  const failed = page.waitForEvent('requestfailed', request => request.url().endsWith('/media/atlas-surveyor.glb'));
  await page.goto('/');
  await failed;
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'poster');
  await expect(page.locator('[data-orbit-poster]')).toHaveCSS('opacity', '1');
  await expect(page.locator('a.lesson-link[href="/learn/orbits/"]')).toBeAttached();
  await page.goto('/learn/orbits/');
  await expect(page.locator('[data-orbit-diagram]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('the astronaut loads on the landing and the lesson uses its own scene', async ({ page }) => {
  test.skip(!(await hasWebGL(page)), 'WebGL 2 required for this model check');
  const astronautRequests: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/media/atlas-astronaut.glb') astronautRequests.push(request.url());
  });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'ready', { timeout: 20_000 });
  expect(astronautRequests).toHaveLength(1);
  await expect(page.getByRole('heading', { name: 'See what you’re learning.' })).toBeVisible();
  await page.goto('/learn/orbits/');
  await expect(page.locator('.lesson-viewport')).toHaveAttribute('data-scene-state', 'ready', { timeout: 20_000 });
  expect(astronautRequests).toHaveLength(1);
});

test('the spacewalk stays live through the visor, sleeve and backpack and reverses to the opening', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 810, height: 510 });
  test.skip(!(await hasWebGL(page)), 'WebGL 2 required for the spacewalk');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', event => {
    if (event.type() === 'error') errors.push(event.text());
  });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'ready', { timeout: 25_000 });
  const nav = page.getByRole('navigation', { name: 'Spacewalk chapters' });
  for (const [label, id, shot] of [
    ['Visor', 'visor', 'visor'],
    ['Heat', 'heat', 'inspection'],
    ['Layers', 'orbit-diagram', 'inspection'],
    ['Pack', 'pack', 'inspection'],
  ]) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page.locator('#' + id + '[data-show] h2')).toBeInViewport({ timeout: 10_000 });
    await expect(stage(page)).toHaveAttribute('data-shot', shot);
  }
  await expect(page.getByRole('link', { name: 'Try the orbit lesson' })).toBeInViewport();
  await page.getByRole('link', { name: 'Back to the start' }).click();
  await expect(page.locator('#arrival[data-show] h1')).toBeInViewport({ timeout: 10_000 });
  await expect(stage(page)).toHaveAttribute('data-shot', 'airlock');
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'ready');
  expect(errors).toEqual([]);
});

test('loss of the active GPU context returns to the still', async ({ page }) => {
  test.skip(!(await hasWebGL(page)), 'WebGL 2 required for this context-loss check');
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'ready', { timeout: 15_000 });
  await expect(page.locator('[data-orbit-poster]')).toHaveCSS('opacity', '0');
  await page.locator('[data-orbit-canvas]').evaluate(canvas => {
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  });
  await expect(stage(page)).toHaveAttribute('data-scene-state', 'poster');
  await expect(page.locator('[data-orbit-poster]')).toHaveCSS('opacity', '1');
  await expect(startLink(page)).toBeVisible();
});

test('the orbit completes once, restarts, pauses on seek, and resets', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/learn/orbits/');
  const progress = orbitProgress(page);
  const position = page.getByLabel('Orbit position', { exact: true });
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible();
  await expect(progress).toHaveValue('0');
  await play.click();
  await page.clock.runFor(12_100);
  await expect(play).toBeVisible();
  await expect(progress).toHaveValue('100');
  await expect(position).toHaveText('100%');
  await play.click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await progress.focus();
  await progress.press('Home');
  await progress.press('ArrowRight');
  await expect(play).toBeVisible();
  await expect(progress).toHaveValue('1');
  await expect(position).toHaveText('1%');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(progress).toHaveValue('0');
  await expect(position).toHaveText('0%');
});

test('the flat view keeps the same orbit direction as the 3D view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/learn/orbits/');
  const diagram = page.locator('[data-orbit-diagram]');
  const ringLayout = await diagram.evaluate(element => {
    const card = element.closest('figure')!.getBoundingClientRect();
    const view = element.getBoundingClientRect();
    const ring = element.querySelector('.diagram-ring')!.getBoundingClientRect();
    return {
      fits: ring.left > card.left && ring.right < card.right && ring.top > view.top && ring.bottom < view.bottom,
      horizontalOffset: Math.abs(ring.left + ring.width / 2 - card.left - card.width / 2),
    };
  });
  expect(ringLayout.fits).toBe(true);
  expect(ringLayout.horizontalOffset).toBeLessThan(1);
  const verticalOffset = () => diagram.evaluate(element => {
    const ring = element.querySelector('.diagram-ring')!.getBoundingClientRect();
    const probe = element.querySelector('.diagram-probe')!.getBoundingClientRect();
    return (probe.top + probe.bottom - ring.top - ring.bottom) / 2;
  });
  await orbitProgress(page).fill('25');
  await expect.poll(verticalOffset).toBeGreaterThan(0);
  await orbitProgress(page).fill('75');
  await expect.poll(verticalOffset).toBeLessThan(0);
});

test('the understanding check explains the result for both choices', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/learn/orbits/');
  const check = page.getByRole('button', { name: 'Check answer' });
  await page.getByRole('radio', { name: 'It changes' }).check();
  await check.click();
  await expect(page.getByText('Follow the circle and compare the distance to Earth’s center.')).toBeVisible();
  await page.getByRole('radio', { name: 'It stays the same' }).check();
  await check.click();
  await expect(page.getByText('Correct. In this circular model, the satellite stays the same distance from Earth’s center.')).toBeVisible();
});
