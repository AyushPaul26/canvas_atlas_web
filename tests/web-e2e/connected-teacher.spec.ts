import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { createServer } from 'vite';
import type { Command } from '../../packages/protocol/src/live-classroom';

// Exercise the connected bundle separately from the public demo. All account
// and inference requests terminate in the test browser before hitting a server.
test('pick an account model, interrupt with a sketch, then continue from the original board', async ({ page }) => {
  test.setTimeout(60000);
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  try {
    await server.listen();
    const url = server.resolvedUrls!.local[0];
    const events: string[] = [];
    const button = (name: string) => page.getByRole('button', { name, exact: true }).last();
    const picker = page.getByLabel('Teaching model', { exact: true });
    let refreshed = false;
    await page.route('**/api/capabilities*', (route) => {
      refreshed ||= route.request().url().includes('refresh=models');
      const models = [{ id: 'first', name: 'First', image: true }];
      if (refreshed) models.push({ id: 'second', name: 'Second', image: false });
      return route.fulfill({
        json: {
          login: true,
          local: true,
          account: {
            id: 'test',
            tutor: true,
            liveEvents: true,
            local: true,
            name: 'Test',
            granted: true,
            models,
            storage: false,
            keys: [],
            hostedVoice: false,
          },
        },
      });
    });
    const outline = {
      title: 'Water on the move',
      reason: 'Follow a puddle.',
      subject: 'Science',
      goals: ['Evaporation', 'Clouds', 'Rain'].map((title) => ({
        title,
        objective: 'Explain ' + title,
        kind: 'open',
        value: 1,
        evidence: 'Describe the change.',
      })),
    };
    await page.route('**/api/ai', async (route) => {
      const req = route.request();
      const { task, model, command } = req.postDataJSON() as { task: string; model: string; command?: Command };
      const modelUse = { requested: model, reported: model + '-snapshot' };
      events.push(model + '/' + (command?.event.kind ?? task));
      if (!command) return route.fulfill({ json: { outline, modelUse } });
      expect(req.headers().accept).toBe('application/x-ndjson');
      const asking = command.event.kind === 'ask';
      if (asking) expect(command.frame.focus).toBe('Puddle');
      const reply = {
        action: 'demonstrate',
        question: 'Where did the water go?',
        verdict: 'unassessed',
        why: 'Trace the energy.',
        cues: [
          {
            say: asking
              ? 'Sunlight warms the water.'
              : command.event.kind === 'continue'
                ? 'Now think about water vapour.'
                : 'Look at the puddle.',
          },
        ],
        marks: asking ? [] : [{ id: 'water', label: 'Puddle', row: 1, column: 1, shape: 'circle', cue: 0 }],
        drawing: asking
          ? [
              {
                id: 'sun',
                kind: 'ellipse',
                points: [
                  [225, 100],
                  [325, 200],
                ],
                label: 'Sun',
                tone: 'gold',
                cue: 0,
              },
            ]
          : [],
      };
      const result = { reply, modelUse, key: command.key, revision: command.revision + 1 };
      return route.fulfill({
        contentType: 'application/x-ndjson',
        body: [{ phase: 'thinking' }, { phase: 'composing' }, { phase: 'checking' }, { result }]
          .map((o) => JSON.stringify(o) + '\n')
          .join(''),
      });
    });
    await page.goto(url + 'teach/#home');
    await expect(page.getByText(/One model available/)).toBeVisible();
    await button('Refresh models').click();
    await picker.selectOption('second');
    await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('How do puddles dry up?');
    await button('Create roadmap').click();
    await expect(page.getByText('Evaporation').first()).toBeVisible();
    expect(events).toEqual(['second/outline']);
    await picker.selectOption('first');
    await button('Start teaching').click();
    await button('Puddle').click();
    await expect(page.locator('.atlas-model-label')).toContainText('first-snapshot');
    await picker.selectOption('second');
    await button('Type').click();
    await page.getByLabel('Your answer').fill('unfinished');
    await button('Quick Ask').click();
    await page.getByLabel('Ask about this step').fill('Can you draw it?');
    await button('Ask Atlas').click();
    await expect(page.getByLabel('Live sketch')).toBeVisible();
    await expect(page.locator('.atlas-model-label')).toContainText('second-snapshot');
    await button('Back to my work').click();
    await expect(button('Puddle')).toBeVisible();
    await expect(page.getByLabel('Your answer')).toHaveValue('unfinished');
    await button('Keep teaching').click();
    await expect(page.getByText('Now think about water vapour.')).toBeVisible();
    expect(events).toEqual(['second/outline', 'first/start', 'second/ask', 'second/continue']);
  } finally {
    await server.close();
  }
});
