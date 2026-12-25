import { fileURLToPath } from 'node:url';
import { NEMOTRON_ID } from '../../packages/protocol/src/classroom';
import { expect, test } from '@playwright/test';
import { createServer } from 'vite';

// The public live demo with AI lessons on: any topic is planned by the free Groq model through /api/ai, while the
// topics the guided lessons cover (fractions here) keep their tested, memory-first lesson and never reach the model.
// The server side is tested in apps/api/test/demo-tutor.test.ts.
test('the live demo plans other topics with the free model and keeps fractions guided', async ({ page }) => {
  test.setTimeout(120000);
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  try {
    await server.listen();
    const url = server.resolvedUrls!.local[0];
    const model = { id: 'groq', name: 'Free open model (Groq)', image: false };
    const account = {
      id: 'demo',
      name: 'Live demo',
      provider: 'Groq',
      granted: true,
      planAvailable: false,
      tutor: true,
      eventReplay: true,
      liveEvents: true,
      models: [model],
      local: true,
      hostedVoice: false,
      keys: [],
      storage: false,
    };
    const asked: { task: string; prompt: string; model: string }[] = [];
    await page.route('**/api/capabilities*', (route) =>
      route.fulfill({ json: { login: false, local: false, demo: true, account } }),
    );
    await page.route('**/api/class', (route) =>
      route.fulfill({ json: { enabled: true, current: null, batch: { name: 'Demo' }, mastery: 2, students: [], common: [] } }),
    );
    await page.route('**/api/ai', (route) => {
      const body = route.request().postDataJSON();
      asked.push(body);
      return route.fulfill({
        json: {
          outline: {
            title: 'Photosynthesis',
            subject: 'Biology',
            reason: 'Start with what a leaf takes in.',
            goals: ['What a leaf takes in', 'What light does', 'What the plant makes'].map((title) => ({
              title,
              objective: 'Explain ' + title.toLowerCase() + '.',
              evidence: 'Says it in their own words.',
              kind: 'open',
              value: 1,
              minutes: 3,
            })),
          },
          modelUse: { requested: 'groq', reported: 'openai/gpt-oss-120b' },
        },
      });
    });

    await page.goto(url + 'teach/#home');
    await expect(page.locator('.demo-guide')).toContainText('Any other topic gets a lesson written by a free AI model.');
    await expect(page.getByText('AI lessons · Free Groq model')).toBeVisible();
    // Nothing here leads to ChatGPT: no sign-in, no usage page.
    await expect(page.getByText('Continue with ChatGPT')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Manage usage/ })).toHaveCount(0);

    await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Photosynthesis');
    await page.getByRole('button', { name: 'Create roadmap' }).click();
    await expect(page.getByRole('heading', { name: /Photosynthesis/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What a leaf takes in' })).toBeVisible();
    await expect(page.getByText('Live teacher · The AI plans one turn at a time')).toBeVisible();
    // The demo has no hosted voice: the browser's own voice reads the lesson.
    await expect(page.getByText('Teacher voice · Device voice')).toBeVisible();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ task: 'outline', prompt: 'Photosynthesis', model: 'groq' });

    await page.goto(url + 'teach/#home');
    await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Fractions');
    await page.getByRole('button', { name: 'Create roadmap' }).click();
    await expect(page.getByRole('heading', { name: /Adding\s*fractions/ })).toBeVisible();
    expect(asked).toHaveLength(1);

    // Settings say where AI lessons come from, and offer no ChatGPT sign-out.
    await page.goto(url + 'teach/#settings');
    await expect(page.getByText(/a free open model on Groq writes new AI lessons/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
    await expect(page.getByLabel('Voice provider')).toHaveValue('device');

    let connected = false;
    await page.route('**/api/capabilities*', (r) => r.fulfill({ json: {
      login: false, local: false, demo: true,
      account: {
        ...account, nvidia: connected ? 'personal' : 'connect',
        models: connected ? [model, { id: NEMOTRON_ID, name: 'Nemotron 3 Ultra · NVIDIA', image: false }] : [model],
      },
    } }));
    await page.route('**/api/nvidia', async (r) => {
      connected = !!r.request().postDataJSON().key;
      await r.fulfill({ json: { connected } });
    });
    await page.goto(url + 'teach/#home');
    await page.reload();
    const picker = page.getByRole('combobox', { name: 'Teaching model' });
    await picker.selectOption('connect-nvidia');
    const dialog = page.getByRole('dialog', { name: 'Nemotron 3 Ultra' });
    await dialog.getByLabel('NVIDIA API key').fill('nvapi-' + 'x'.repeat(25));
    await dialog.getByRole('button', { name: 'Select Nemotron 3 Ultra' }).click();
    await expect(picker).toHaveValue(NEMOTRON_ID);
    await picker.selectOption('groq');
    await expect(picker).toHaveValue('groq');
    await picker.selectOption(NEMOTRON_ID);
    await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Photosynthesis');
    await page.getByRole('button', { name: 'Create roadmap' }).click();
    await expect.poll(() => asked.length).toBe(2);
    expect(asked[1].model).toBe(NEMOTRON_ID);
    expect(JSON.stringify(asked)).not.toContain('nvapi-');
    await page.goto(url + 'teach/#settings');
    await page.getByRole('button', { name: 'Disconnect NVIDIA' }).click();
    await expect(picker).toHaveValue('groq');
  } finally {
    await server.close();
  }
});
