import { expect, test, type Page } from '@playwright/test';
import { lesson, placed, teach } from './scene-helpers';

// The scene board performing whole lessons, with the tutor simulated in the browser and captions for narration (the
// test browser has no voice): entrances timed to the words, flowing strokes, trails, pause and resume, replay,
// reopening, sliders that drive the drawing, reduced motion, and scenes with faults.
const shot = async (page: Page, name: string) => {
  if (process.env.ATLAS_SHOTS) await page.screenshot({ path: process.env.ATLAS_SHOTS + '/' + name + '.png' });
};
const object = (page: Page, id: string) => page.locator('[data-object="' + id + '"]');

const waterCycle = lesson(
  [
    'The Sun sends heat down to the sea, and a cloud waits above.',
    'A drop of water rises from the sea as vapour: this is evaporation.',
    'Later the cloud lets it fall again as rain.',
  ],
  {
    objects: [
      { id: 'cloud', kind: 'ellipse', label: 'Cloud', x: 250, y: 90, w: 190, h: 70, tone: 'ink' },
      { id: 'sea', kind: 'rect', label: 'Sea', x: 60, y: 345, w: 520, h: 70, tone: 'sky', fill: true },
      { id: 'sun', kind: 'circle', label: 'Sun', x: 520, y: 80, r: 34, tone: 'gold', fill: true },
      { id: 'heat', kind: 'arrow', label: 'Heat', points: [[500, 120], [380, 335]], tone: 'gold', flow: true },
      { id: 'drop', kind: 'dot', label: 'Drop', x: 300, y: 335, r: 9, tone: 'sky', cue: 1 },
      { id: 'note', kind: 'text', label: 'Evaporation', text: 'Evaporation', x: 740, y: 200, tone: 'mint', cue: 1 },
      { id: 'rain', kind: 'arrow', label: 'Rain', points: [[215, 135], [170, 335]], tone: 'sky', flow: true, cue: 2 },
      { id: 'loop', kind: 'text', label: 'The water cycle', text: 'sea → cloud → sea', x: 740, y: 260, cue: 2 },
    ],
    actions: [
      { do: 'path', target: 'drop', cue: 1, ms: 2600, trail: true, points: [[300, 335], [282, 240], [262, 132]] },
      { do: 'pulse', target: 'cloud', cue: 2 },
    ],
  },
);
const finished = async (page: Page) => {
  await expect(object(page, 'rain')).toBeVisible({ timeout: 30000 });
  await expect.poll(() => page.locator('[data-enter="entering"]').count(), { timeout: 15000 }).toBe(0);
  await expect.poll(() => placed(page, 'drop'), { timeout: 15000 }).toEqual([262, 132]);
};

test('a lesson is performed with the words, holds on pause, performs again on replay, and reopens finished', async ({ page }) => {
  test.setTimeout(150000);
  const { server } = await teach(page, waterCycle, 'How does rain form?');
  try {
    const board = page.getByRole('group', { name: 'Teaching board' });
    await expect(board).toBeVisible();
    // Entrances follow the words, not the order written: the sea is named before the cloud.
    await expect(object(page, 'sea')).toBeVisible({ timeout: 15000 });
    expect(await object(page, 'cloud').count()).toBe(0);
    expect(await object(page, 'drop').count()).toBe(0);
    await expect(object(page, 'cloud')).toBeVisible({ timeout: 15000 });
    // Ink draws on, then a flowing stroke keeps moving.
    await expect(object(page, 'heat').locator('.scene-flow').first()).toBeVisible({ timeout: 15000 });
    await shot(page, 'water-1');

    // The drop rises with the second sentence, leaving a trail. Pause holds it mid-flight.
    await expect(object(page, 'drop')).toBeVisible({ timeout: 20000 });
    await expect.poll(async () => (await placed(page, 'drop'))[1], { timeout: 15000 }).toBeLessThan(320);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(page.locator('.scene-board.is-paused')).toBeVisible();
    await page.waitForTimeout(150);
    const held = await placed(page, 'drop');
    const trail = await page.locator('.scene-trail').getAttribute('points');
    expect(held[1]).toBeGreaterThan(132);
    await shot(page, 'water-2-paused');
    await page.waitForTimeout(900);
    expect(await placed(page, 'drop')).toEqual(held);
    expect(await page.locator('.scene-trail').getAttribute('points')).toBe(trail);
    // Resume carries on from there.
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect.poll(async () => (await placed(page, 'drop'))[1], { timeout: 15000 }).toBeLessThan(held[1] - 5);
    await finished(page);
    await shot(page, 'water-3-finished');

    // Replay performs the explanation again from its first sentence, and ends on the same board.
    await page.getByRole('button', { name: 'Replay', exact: true }).click();
    await expect(object(page, 'drop')).toHaveCount(0);
    await expect(object(page, 'rain')).toHaveCount(0);
    await finished(page);
    await expect(page.locator('.scene-trail')).toHaveCount(1);

    // Any object can still be asked about.
    // (A filled shape is picked anywhere inside it; a hollow one along its outline.)
    await board.getByRole('button', { name: 'Sea', exact: true }).click();
    await expect(page.locator('.lab-line').getByRole('button', { name: /^Sea/ })).toBeVisible();
    await object(page, 'cloud').click({ position: { x: 4, y: 35 } });
    await expect(page.locator('.lab-line').getByRole('button', { name: /^Cloud/ })).toBeVisible();

    // Saved and reopened: the finished board, with nothing performing.
    await page.getByRole('button', { name: 'Save progress', exact: true }).last().click();
    await page.getByRole('button', { name: /Just save and exit/ }).click();
    await page.getByRole('button', { name: 'Save on this device', exact: true }).last().click();
    await page.locator('.entryLink').first().click();
    await expect(page.getByRole('group', { name: 'Teaching board' })).toBeVisible();
    await expect(object(page, 'rain')).toBeVisible();
    expect(await page.locator('[data-enter="entering"]').count()).toBe(0);
    expect(await placed(page, 'drop')).toEqual([262, 132]);
    expect(await page.locator('.scene-ripple').count()).toBe(0);
  } finally {
    await server.close();
  }
});

test('sliders drive the drawing and its words; the tutor and the student share them', async ({ page }) => {
  test.setTimeout(90000);
  const square = lesson(['Here is a square.', 'Watch its side grow to four.'], {
    objects: [
      { id: 'sq', kind: 'rect', label: 'Square', x: 120, y: 110, w: 80, h: 80, tone: 'sky', fill: true, bind: { w: 's*40', h: 's*40' } },
      { id: 'area', kind: 'text', label: 'Area', text: 'Area = {s} × {s} = {s*s}', x: 700, y: 200, tone: 'gold' },
    ],
    controls: [{ id: 's', label: 'Side', min: 1, max: 6, step: 1, value: 2 }],
    actions: [{ do: 'set', target: 's', value: 4, cue: 1, at: 0.3, ms: 1500 }],
  });
  const { server, turns } = await teach(page, square, 'Area of a square');
  try {
    const board = page.getByRole('group', { name: 'Teaching board' });
    await expect(board.getByText('Area = 2 × 2 = 4')).toBeVisible({ timeout: 15000 });
    // The tutor moves the slider as it speaks; the slider shows it is being moved, and the picture follows.
    await expect(page.locator('.lab-slider.driven')).toBeVisible({ timeout: 15000 });
    await expect(board.getByText('Area = 4 × 4 = 16')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.lab-slider.driven')).toHaveCount(0);
    const width = () => object(page, 'sq').evaluate((el) => (el as unknown as SVGGraphicsElement).getBBox().width);
    expect(await width()).toBeGreaterThan(150);
    await shot(page, 'square-tutor');
    // The student's change wins from here, and the tutor's next turn is told the value.
    await page.getByLabel('Side', { exact: true }).fill('3');
    await expect(board.getByText('Area = 3 × 3 = 9')).toBeVisible();
    expect(await width()).toBeLessThan(140);
    await board.getByRole('button', { name: 'Square', exact: true }).click();
    await page.getByRole('button', { name: /Check my change/ }).click();
    await expect.poll(() => turns.find((t) => t.kind === 'experiment')?.context ?? '').toContain('"sliders"');
    const sent = turns.find((t) => t.kind === 'experiment')!;
    expect(sent.focus).toBe('Square');
    expect(JSON.parse(sent.context!).sceneExperiment).toMatchObject({ kind: 'sliders', controls: { s: 3 } });
  } finally {
    await server.close();
  }
});

test('with reduced motion, each state appears without the movement', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { server } = await teach(page, waterCycle, 'How does rain form?');
  try {
    await expect(page.getByRole('group', { name: 'Teaching board' })).toBeVisible();
    await expect(object(page, 'drop')).toBeVisible({ timeout: 30000 });
    // The drop is at its start or at its end, never in between; nothing draws on, ripples or leans.
    const seen = new Set<string>();
    for (let i = 0; i < 25; i++) {
      seen.add((await placed(page, 'drop')).join(','));
      expect(await page.locator('[data-enter="entering"]').count()).toBe(0);
      expect(await page.locator('.scene-ripple').count()).toBe(0);
      await page.waitForTimeout(120);
    }
    expect([...seen].every((p) => p === '300,335' || p === '262,132')).toBe(true);
    await expect.poll(() => placed(page, 'drop'), { timeout: 20000 }).toEqual([262, 132]);
    // The trail is still shown (it is information, not motion), and the camera has not moved.
    await expect(page.locator('.scene-trail')).toHaveCount(1);
    expect(await page.locator('.scene-art > g').getAttribute('transform')).toContain('scale(1)');
    await shot(page, 'water-reduced');
  } finally {
    await server.close();
  }
});

test('a scene with faults keeps what is valid; one with nothing usable falls back to the drawing', async ({ page }) => {
  test.setTimeout(90000);
  const faulty = lesson(['Here is the Sun.'], {
    objects: [
      { id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, r: 40, tone: 'gold', bind: { r: 'missing*2' } },
      { id: 'pot', kind: 'teapot', label: 'Teapot', x: 100, y: 100 },
      { id: 'words', kind: 'text', label: 'Words', text: 'Value {alert(1)}', x: 700, y: 100 },
    ],
    actions: [
      { do: 'move', target: 'ghost', to: [10, 10], cue: 0 },
      { do: 'highlight', target: 'sun', cue: 7 },
      { do: 'explode', target: 'sun', cue: 0 },
    ],
  });
  const useless = lesson(
    ['Here it is another way.'],
    { objects: [{ id: 'pot', kind: 'teapot', label: 'Teapot' }], graph: { left: 5, right: 1, bottom: 0, top: 1 } },
    { drawing: [{ id: 'sun', kind: 'ellipse', points: [[400, 175], [500, 275]], label: 'Sun', tone: 'gold', cue: 0 }] },
  );
  const { server } = await teach(page, (command: { event: { kind: string } }) => (command.event.kind === 'start' ? faulty : useless));
  try {
    const board = page.getByRole('group', { name: 'Teaching board' });
    await expect(object(page, 'sun')).toBeVisible({ timeout: 15000 });
    await expect(board.getByRole('button')).toHaveCount(1);
    // The late highlight was moved to the last sentence; the lesson carries on, with no error shown.
    await expect(object(page, 'sun')).toHaveClass(/lit/, { timeout: 15000 });
    await expect(page.getByText('What did you notice?').first()).toBeVisible();
    await expect(page.getByText(/invalid teaching action|could not be shown/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Keep teaching', exact: true }).click();
    await expect(page.getByLabel('Live sketch')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('group', { name: 'Teaching board' })).toHaveCount(0);
  } finally {
    await server.close();
  }
});

test('between turns, what stays on the board glides to its new place and only new things are drawn', async ({ page }) => {
  test.setTimeout(90000);
  const first = lesson(['Here is the Sun.'], {
    objects: [{ id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, r: 40, tone: 'gold', fill: true }],
  });
  const second = lesson(['Now the Moon joins it.'], {
    objects: [
      { id: 'sun', kind: 'circle', label: 'Sun', x: 200, y: 225, r: 40, tone: 'gold', fill: true },
      { id: 'moon', kind: 'dot', label: 'Moon', x: 600, y: 225, r: 12, tone: 'ink' },
    ],
  });
  const { server, turns } = await teach(page, (command: { event: { kind: string } }) => (command.event.kind === 'start' ? first : second));
  try {
    await expect(object(page, 'sun')).toHaveAttribute('data-enter', 'done', { timeout: 20000 });
    expect(await placed(page, 'sun')).toEqual([450, 225]);
    await expect(page.getByRole('button', { name: 'Keep teaching', exact: true })).toBeEnabled({ timeout: 15000 });
    await page.getByRole('button', { name: 'Keep teaching', exact: true }).click();
    // The tutor was told what is on the board, so it can keep the same names.
    await expect.poll(() => turns.at(-1)?.context ?? '').toContain('"visibleObjects":[["sun","Sun","circle",450,225]]');
    // The Sun is never redrawn: it slides from the middle to the left, passing in between.
    const seen: number[] = [];
    await expect
      .poll(
        async () => {
          expect(await object(page, 'sun').getAttribute('data-enter')).toBe('done');
          seen.push((await placed(page, 'sun'))[0]);
          return seen.at(-1);
        },
        { timeout: 15000, intervals: [40] },
      )
      .toBe(200);
    expect(seen.some((x) => x > 205 && x < 445)).toBe(true);
    await expect(object(page, 'moon')).toBeVisible({ timeout: 15000 });
  } finally {
    await server.close();
  }
});
