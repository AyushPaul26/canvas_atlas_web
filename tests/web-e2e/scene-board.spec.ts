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
        ms: 2500,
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

async function teach(page: Page, reply: unknown, events: { kind: string; focus: string }[]) {
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  await page.route('**/api/capabilities*', (route) => route.fulfill({ json: capabilities }));
  await page.route('**/api/ai', async (route) => {
    const { task, command } = route.request().postDataJSON() as { task: string; command?: Command };
    if (!command) return route.fulfill({ json: { outline, modelUse: { requested: 'first' } } });
    events.push({ kind: command.event.kind, focus: command.frame.focus });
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
  const events: { kind: string; focus: string }[] = [];
  const server = await teach(page, orbitReply, events);
  try {
    const board = page.getByRole('group', { name: 'Teaching board' });
    await expect(board).toBeVisible();
    await expect(board.getByRole('button', { name: 'Sun', exact: true })).toBeVisible();
    await expect(page.locator('[data-object="sun"]')).toHaveClass(/lit/);
    // Earth starts at its first point and travels along the orbit while the first sentence is spoken.
    const start = await offset(page, 'earth');
    expect(start[0]).toBeGreaterThan(400);
    await expect.poll(async () => (await offset(page, 'earth'))[0], { timeout: 8000 }).toBeLessThan(400);
    await expect.poll(async () => (await offset(page, 'earth'))[0], { timeout: 8000 }).toBeLessThan(150.5);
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
  } finally {
    await server.close();
  }
});

test('with the switch off, the classroom keeps the earlier board', async ({ page }) => {
  test.setTimeout(60000);
  const events: { kind: string; focus: string }[] = [];
  const reply = {
    ...orbitReply,
    drawing: [{ id: 'sun', kind: 'ellipse', points: [[400, 175], [500, 275]], label: 'Sun', tone: 'gold', cue: 0 }],
  };
  await page.addInitScript(() => localStorage.setItem('atlas-flags', JSON.stringify({ richBoard: false })));
  const server = await teach(page, reply, events);
  try {
    await expect(page.getByLabel('Live sketch')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Teaching board' })).toHaveCount(0);
  } finally {
    await server.close();
  }
});
