import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { createServer } from 'vite';

// A student signed in with ChatGPT runs out of their plan in the middle of a lesson. The classroom shows where ChatGPT
// lets apps use credits, and goes on with the same turn once that is done. The server side of the limit is tested in
// apps/api/test/scene-turns.test.ts.
test('when the ChatGPT plan is used up, the lesson says how to go on with credits and then goes on', async ({ page }) => {
  test.setTimeout(120000);
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  try {
    await server.listen();
    const account = {
      id: 'owner', name: 'Learner', granted: true, planAvailable: false, tutor: true, eventReplay: true, liveEvents: true,
      models: [{ id: 'fixture', name: 'Fixture', image: false }], local: true, hostedVoice: false, keys: [], storage: false,
    };
    const limit = { message: 'ChatGPT usage limit reached. To go on with your credits, allow it in ChatGPT settings, then try again.', status: 429, code: 'plan-limit' };
    let credits = false,
      turns = 0;
    await page.route('**/api/capabilities*', (r) => r.fulfill({ json: { login: true, local: true, account } }));
    await page.route('**/api/class', (r) => r.fulfill({ json: { enabled: false } }));
    await page.route('**/api/ai', (r) => {
      const input = r.request().postDataJSON();
      const modelUse = { requested: 'fixture', reported: 'fixture' };
      if (input.task === 'outline')
        return r.fulfill({
          json: {
            outline: { title: 'Tides', subject: 'Science', reason: 'Start with the Moon.', goals: ['The Moon pulls', 'High water', 'Low water'].map((title) => ({ title, objective: 'Explain it.', evidence: 'Says it.', kind: 'open', value: 1, minutes: 3 })) },
            modelUse,
          },
        });
      turns++;
      const event = credits
        ? { result: { reply: { action: 'explain', cues: [{ say: 'The Moon pulls the sea toward it.' }], question: 'What pulls the sea?', verdict: 'unassessed', why: 'To see it.' }, modelUse, key: input.command.key, revision: input.command.revision + 1 } }
        : { error: limit };
      return r.fulfill({ contentType: 'application/x-ndjson', body: JSON.stringify(event) + '\n' });
    });
    await page.goto(server.resolvedUrls!.local[0] + 'teach/#home');
    await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Tides');
    await page.getByRole('button', { name: 'Create roadmap' }).click();
    await page.getByRole('button', { name: 'Start teaching' }).last().click();

    const dialog = page.getByRole('dialog', { name: 'Your ChatGPT plan limit is reached' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('100%').first()).toBeVisible();
    await expect(dialog.getByRole('link', { name: /Open ChatGPT usage settings/ })).toHaveAttribute('href', 'https://chatgpt.com/settings/usage');
    await dialog.screenshot({ path: test.info().outputPath('limit.png') });
    expect(turns).toBe(1);
    credits = true;
    await dialog.getByRole('button', { name: /continue/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('The Moon pulls the sea toward it.').first()).toBeVisible({ timeout: 15000 });
    expect(turns).toBe(2);
  } finally {
    await server.close();
  }
});
