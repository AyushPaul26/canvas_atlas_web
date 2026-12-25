import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'vite';
import type { Command } from '../../packages/protocol/src/live-classroom';

// The scene board in the connected classroom, with the tutor simulated in the browser: objects draw on with their
// sentence, a body moves along its path while Atlas speaks, a later label is revealed on cue, and every object can be
// asked about. Nothing leaves the test browser.
const capabilities = {
  login: true,
  local: true,
  account: {
    id: 'test',
    tutor: true,
    liveEvents: true,
    local: true,
    name: 'Test',
    granted: true,
    models: [{ id: 'first', name: 'First', image: false }],
    storage: false,
    keys: [],
    hostedVoice: false,
  },
};
const outline = {
  title: 'Days and years',
  reason: 'Start from the Sun.',
  subject: 'Science',
  goals: ['A year', 'A day', 'Seasons'].map((title) => ({
    title,
    objective: 'Explain ' + title,
    kind: 'open',
    value: 1,
    evidence: 'Describe it.',
  })),
};
export const orbitReply = {
  action: 'demonstrate',
  question: 'What does one trip around the Sun take?',
  verdict: 'unassessed',
  why: 'A year is one orbit.',
  cues: [{ say: 'Here is the Sun, and Earth on its path.' }, { say: 'One whole trip around is a year.' }],
  marks: [],
  scene: {
    objects: [
      { id: 'orbit', kind: 'ellipse', label: 'Orbit', x: 450, y: 225, w: 600, h: 300, tone: 'ink' },
      { id: 'sun', kind: 'circle', label: 'Sun', x: 450, y: 225, r: 40, tone: 'gold', fill: true },
      { id: 'earth', kind: 'dot', label: 'Earth', x: 750, y: 225, r: 12, tone: 'sky' },
      { id: 'year', kind: 'equation', label: 'One orbit is one year', text: '1 orbit = 365 days', x: 450, y: 410, cue: 1 },
    ],
    actions: [
      { do: 'highlight', target: 'sun', cue: 0, at: 0 },
      {
        do: 'path',
        target: 'earth',
        cue: 0,
        at: 0,
        ms: 6000,
        points: [
          [750, 225],
          [662, 331],
          [450, 375],
          [238, 331],
          [150, 225],
        ],
      },
      { do: 'show', target: 'year', cue: 1, at: 0 },
    ],
  },
};

async function teach(page: Page, reply: unknown, events: { kind: string; focus: string; context?: string }[]) {
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  await page.route('**/api/capabilities*', (route) => route.fulfill({ json: capabilities }));
  await page.route('**/api/ai', async (route) => {
    const { task, command, context } = route.request().postDataJSON() as {
      task: string;
      command?: Command;
      context?: string;
    };
    if (!command) return route.fulfill({ json: { outline, modelUse: { requested: 'first' } } });
    events.push({ kind: command.event.kind, focus: command.frame.focus, context });
    const result = { reply, modelUse: { requested: 'first' }, key: command.key, revision: command.revision + 1 };
    void task;
    return route.fulfill({
      contentType: 'application/x-ndjson',
      body: [{ phase: 'thinking' }, { result }].map((o) => JSON.stringify(o) + '\n').join(''),
    });
  });
  await page.goto(server.resolvedUrls!.local[0] + 'teach/#home');
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Why is a year longer than a day?');
  await page.getByRole('button', { name: 'Create roadmap', exact: true }).last().click();
  await page.getByRole('button', { name: 'Start teaching', exact: true }).last().click();
  return server;
}
const offset = async (page: Page, id: string) => {
  const t = (await page.locator('[data-object="' + id + '"]').getAttribute('transform')) ?? '';
  const [, x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t) ?? [];
  return [Number(x), Number(y)];
};

test('a scene moves in time with the voice, reveals on cue and answers about any object', async ({ page }) => {
  test.setTimeout(60000);
  const events: { kind: string; focus: string; context?: string }[] = [];
  const server = await teach(page, orbitReply, events);
  try {
    const board = page.getByRole('group', { name: 'Teaching board' });
    await expect(board).toBeVisible();
    await expect(board.getByRole('button', { name: 'Sun', exact: true })).toBeVisible();
    await expect(page.locator('[data-object="sun"]')).toHaveClass(/lit/);
    // Earth starts at its first point and travels along the orbit while the first sentence is spoken.
    // (A slow, six-second journey, so a busy test machine still sees it under way.)
    const start = await offset(page, 'earth');
    expect(start[0]).toBeGreaterThan(200);
    await expect.poll(async () => (await offset(page, 'earth'))[0], { timeout: 15000 }).toBeLessThan(150.05);
    const end = await offset(page, 'earth');
    expect(end[0]).toBeCloseTo(150, 0);
    expect(end[1]).toBeCloseTo(225, 0);
    // The equation waits for the second sentence.
    await expect(page.locator('[data-object="year"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-object="year"] .katex')).toBeVisible();
    // Any object can be asked about.
    await board.getByRole('button', { name: 'Earth', exact: true }).click();
    await page.getByRole('button', { name: 'Quick Ask', exact: true }).last().click();
    await page.getByLabel('Ask about this step').fill('Why does it go round?');
    await page.getByRole('button', { name: 'Ask Atlas', exact: true }).last().click();
    await expect.poll(() => events.map((e) => e.kind + ':' + e.focus)).toContain('ask:Earth');
    // Every turn tells the server this board shows scenes, first in the context so a cut context still says so.
    expect(events.every((e) => e.context?.startsWith('{"richBoard":true,'))).toBe(true);
  } finally {
    await server.close();
  }
});

test('with the switch off, the classroom keeps the earlier board', async ({ page }) => {
  test.setTimeout(60000);
  const events: { kind: string; focus: string; context?: string }[] = [];
  const reply = {
    ...orbitReply,
    drawing: [{ id: 'sun', kind: 'ellipse', points: [[400, 175], [500, 275]], label: 'Sun', tone: 'gold', cue: 0 }],
  };
  await page.addInitScript(() => localStorage.setItem('atlas-flags', JSON.stringify({ richBoard: false })));
  const server = await teach(page, reply, events);
  try {
    await expect(page.getByLabel('Live sketch')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Teaching board' })).toHaveCount(0);
    expect(events.some((e) => e.context?.includes('richBoard'))).toBe(false);
  } finally {
    await server.close();
  }
});

const turn = (extra: object) => ({
  action: 'experiment',
  question: 'What do you notice?',
  verdict: 'unassessed',
  why: 'Try it yourself.',
  cues: [{ say: 'Move the slider and watch.' }, { say: 'Then tell me what changed.' }],
  marks: [],
  ...extra,
});

test('a graph the tutor designs can be explored, and the tutor sees the values', async ({ page }) => {
  test.setTimeout(60000);
  const events: { kind: string; focus: string; context?: string }[] = [];
  const reply = turn({
    scene: {
      objects: [],
      controls: [
        { id: 'c', label: 'c', min: -9, max: 9, value: 4 },
        { id: 'h', label: 'Point x', min: -4, max: 4, value: 1, step: 0.5 },
      ],
      graph: {
        left: -5,
        right: 5,
        bottom: -10,
        top: 10,
        plots: [{ id: 'curve', label: 'y = x² − c', y: 'x^2 - c' }],
        points: [{ id: 'p', label: 'P', x: 'h', y: 'h^2 - c', dragX: 'h' }],
      },
      actions: [{ do: 'set', target: 'c', value: 1, cue: 1, ms: 0 }],
    },
  });
  const server = await teach(page, reply, events);
  try {
    const graph = page.getByRole('region', { name: 'Interactive graph' });
    await expect(graph.locator('svg').first()).toBeVisible();
    // The tutor sets c to 1 as it says the second sentence; the point follows.
    await expect(graph.getByText('P (1, 0)')).toBeVisible({ timeout: 10000 });
    await page.getByLabel('c', { exact: true }).fill('5');
    await expect(graph.getByText('P (1, -4)')).toBeVisible();
    await page.getByRole('button', { name: /Check my change/ }).click();
    await expect.poll(() => events.find((e) => e.kind === 'experiment')?.context ?? '').toContain('"c":5');
    const context = JSON.parse(events.find((e) => e.kind === 'experiment')!.context!);
    expect(context.sceneExperiment).toMatchObject({ kind: 'graph', controls: { c: 5, h: 1 }, readings: { 'p.y': -4 } });
    if (process.env.ATLAS_SHOTS) await page.screenshot({ path: process.env.ATLAS_SHOTS + '/graph.png' });
  } finally {
    await server.close();
  }
});

test('a mechanics experiment runs, pauses and reports what the student sees', async ({ page }) => {
  test.setTimeout(60000);
  const events: { kind: string; focus: string; context?: string }[] = [];
  const reply = turn({
    scene: {
      objects: [{ id: 'title', kind: 'text', label: 'Falling ball', text: 'Drop the ball', x: 450, y: 40 }],
      controls: [{ id: 'g', label: 'Gravity', min: 0, max: 20, value: 9.8, unit: 'm/s²' }],
      physics: {
        bodies: [
          { id: 'ground', shape: 'rect', x: 5, y: 6, width: 12, height: 0.4, isStatic: true, color: '#5b6b80' },
          { id: 'ball', shape: 'circle', x: 5, y: 1, radius: 0.4, restitution: 0.6, label: 'Ball' },
        ],
        bindings: [{ controlId: 'g', target: 'gravityY' }],
      },
    },
  });
  const server = await teach(page, reply, events);
  try {
    const stage = page.getByRole('region', { name: 'Mechanics experiment' });
    const ball = stage.locator('[data-body="ball"] circle');
    await expect(ball).toBeVisible();
    await expect(stage.getByRole('button', { name: 'Ball', exact: true })).toBeVisible();
    await expect(page.getByLabel('Gravity')).toHaveValue('9.8');
    const y0 = Number(await ball.getAttribute('cy'));
    await expect.poll(async () => Number(await ball.getAttribute('cy')), { timeout: 8000 }).toBeGreaterThan(y0 + 40);
    if (process.env.ATLAS_SHOTS) await page.screenshot({ path: process.env.ATLAS_SHOTS + '/physics.png' });
    await stage.getByRole('button', { name: 'Pause experiment' }).click();
    // A frame already on its way from the worker may land just after the click; then the board holds still.
    await page.waitForTimeout(300);
    const held = await ball.getAttribute('cy');
    await page.waitForTimeout(500);
    expect(await ball.getAttribute('cy')).toBe(held);
    await page.getByRole('button', { name: /Check my change/ }).click();
    await expect.poll(() => events.find((e) => e.kind === 'experiment')?.context ?? '').toContain('ball.vy_m_s');
    const context = JSON.parse(events.find((e) => e.kind === 'experiment')!.context!);
    expect(context.sceneExperiment.kind).toBe('physics');
    expect(context.sceneExperiment.readings.time_s).toBeGreaterThan(0);
  } finally {
    await server.close();
  }
});

test('orbits run from one model, flat or in 3D, and the tutor sees how far each body has gone', async ({ page }) => {
  test.setTimeout(60000);
  const events: { kind: string; focus: string; context?: string }[] = [];
  const reply = turn({
    scene: {
      objects: [],
      orbits: {
        centre: { label: 'Sun' },
        bodies: [
          { id: 'earth', label: 'Earth', distance: 3, period: 4, size: 0.3, spin: 1 },
          { id: 'mars', label: 'Mars', distance: 4.5, period: 8, size: 0.25, tone: 'rose' },
        ],
        unit: 'year',
      },
      actions: [
        { do: 'highlight', target: 'earth', cue: 0 },
        { do: 'hide', target: 'mars', cue: 0 },
        { do: 'show', target: 'mars', cue: 1 },
      ],
    },
  });
  const server = await teach(page, reply, events);
  try {
    const stage = page.getByRole('region', { name: 'Orbit model' });
    const flat = stage.getByRole('group', { name: 'Orbits seen from above' });
    const earth = flat.locator('[data-body="earth"] circle').first();
    await expect(earth).toBeVisible();
    await expect(flat.locator('[data-body="earth"]')).toHaveClass(/lit/);
    const x0 = Number(await earth.getAttribute('cx'));
    await expect.poll(async () => Math.abs(Number(await earth.getAttribute('cx')) - x0), { timeout: 5000 }).toBeGreaterThan(20);
    // Mars is revealed with the second sentence.
    await expect(flat.getByRole('button', { name: 'Mars' })).toBeVisible({ timeout: 10000 });
    await stage.getByRole('button', { name: '3D view' }).click();
    const space = stage.getByRole('region', { name: 'Orbits in 3D' });
    await expect(space.locator('canvas')).toBeVisible();
    await expect(space.locator('.space-labels span', { hasText: 'Earth' })).toBeVisible();
    await expect(space.locator('.space-labels span', { hasText: 'Earth' })).toHaveClass(/lit/);
    await space.getByRole('button', { name: 'Rotate left' }).click();
    await space.getByRole('button', { name: 'Zoom in' }).click();
    await stage.getByRole('button', { name: 'Flat view' }).click();
    await expect(flat).toBeVisible();
    await page.getByRole('button', { name: /Check my change|Keep teaching/ }).first().click();
    await expect.poll(() => events.at(-1)?.context ?? '').toContain('earth.orbits');
    const context = JSON.parse(events.at(-1)!.context!);
    expect(context.sceneExperiment.kind).toBe('orbits');
    expect(context.sceneExperiment.readings['earth.orbits']).toBeGreaterThan(0);
    if (process.env.ATLAS_SHOTS) await page.screenshot({ path: process.env.ATLAS_SHOTS + '/orbits.png' });
  } finally {
    await server.close();
  }
});

test('a 3D scene shows its shapes, follows the tutor and explains itself in words', async ({ page }) => {
  test.setTimeout(60000);
  const events: { kind: string; focus: string; context?: string }[] = [];
  const reply = turn({
    scene: {
      objects: [],
      space: {
        nodes: [
          { id: 'wall', kind: 'sphere', label: 'Cell membrane', position: [0, 0, 0], scale: [6, 6, 6], tone: 'wireframe' },
          { id: 'nucleus', kind: 'sphere', label: 'Nucleus', position: [0, 0, 0], scale: [2, 2, 2], tone: 'violet' },
          { id: 'cargo', kind: 'box', label: 'Protein', position: [1.5, 0, 0], scale: [0.5, 0.5, 0.5], tone: 'gold' },
        ],
        camera: { position: [0, 4, 12], target: [0, 0, 0] },
        description: 'A cell with its nucleus in the middle and a protein leaving it.',
      },
      actions: [
        { do: 'highlight', target: 'nucleus', cue: 0 },
        { do: 'move', target: 'cargo', xyz: [4, 0, 0], cue: 1, ms: 600 },
      ],
    },
  });
  const server = await teach(page, reply, events);
  try {
    const view = page.getByRole('img', { name: 'A cell with its nucleus in the middle and a protein leaving it.' });
    await expect(view).toBeVisible();
    await expect(view.locator('canvas')).toBeVisible();
    await expect(view.locator('.space-labels span', { hasText: 'Nucleus' })).toHaveClass(/lit/);
    const label = view.locator('.space-labels span', { hasText: 'Protein' });
    await expect(label).toBeVisible();
    const left = async (name: string) =>
      parseFloat(
        /left:\s*([\d.]+)px/.exec(
          (await view.locator('.space-labels span', { hasText: name }).getAttribute('style')) ?? '',
        )?.[1] ?? '0',
      );
    // The protein starts 1.5 units from the nucleus and moves out to 4 with the second sentence; its label follows.
    await expect
      .poll(async () => (await left('Protein')) - (await left('Nucleus')), { timeout: 10000 })
      .toBeGreaterThan(110);
    await view.focus();
    await page.keyboard.press('ArrowLeft');
    await page.getByRole('button', { name: 'Reset view' }).click();
    if (process.env.ATLAS_SHOTS) await page.screenshot({ path: process.env.ATLAS_SHOTS + '/space.png' });
  } finally {
    await server.close();
  }
});
