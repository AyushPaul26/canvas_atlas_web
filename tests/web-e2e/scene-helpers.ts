// Shared by the scene board's browser tests: the connected classroom with the tutor simulated in the browser.
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { createServer } from 'vite';
import type { Command } from '../../packages/protocol/src/live-classroom';

export type Turn = { kind: string; focus: string; context?: string };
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
const outline = (title: string) => ({
  title,
  reason: 'Start from what you can see.',
  subject: 'Science',
  goals: ['First idea', 'Second idea', 'Third idea'].map((goal) => ({
    title: goal,
    objective: 'Explain ' + goal,
    kind: 'open',
    value: 1,
    evidence: 'Describe it.',
  })),
});
/** A tutor reply around a scene. */
export const lesson = (cues: string[], scene: unknown, extra: object = {}) => ({
  action: 'demonstrate',
  question: 'What did you notice?',
  verdict: 'unassessed',
  why: 'See it happen.',
  cues: cues.map((say) => ({ say })),
  marks: [],
  scene,
  ...extra,
});

/**
 * Opens the classroom and starts a lesson. `reply` answers every teaching turn (a function may answer by event).
 * Returns the server to close and the turns the classroom sent.
 */
export type Plan = { visuals?: string[]; area?: string; choose?: string };
export async function teach(page: Page, reply: unknown | ((command: Command) => unknown), topic = 'Teach me this', plan: Plan = {}) {
  const turns: Turn[] = [];
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  await page.route('**/api/capabilities*', (route) => route.fulfill({ json: capabilities }));
  await page.route('**/api/ai', async (route) => {
    const { command, context } = route.request().postDataJSON() as { command?: Command; context?: string };
    if (!command) {
      turns.push({ kind: 'outline', focus: '', context });
      const made = outline(topic);
      return route.fulfill({
        json: {
          outline: { ...made, area: plan.area, goals: made.goals.map((g, i) => ({ ...g, visual: plan.visuals?.[i] })) },
          modelUse: { requested: 'first' },
        },
      });
    }
    turns.push({ kind: command.event.kind, focus: command.frame.focus, context });
    const result = {
      reply: typeof reply === 'function' ? reply(command) : reply,
      modelUse: { requested: 'first' },
      key: command.key,
      revision: command.revision + 1,
    };
    return route.fulfill({
      contentType: 'application/x-ndjson',
      body: [{ phase: 'thinking' }, { result }].map((o) => JSON.stringify(o) + '\n').join(''),
    });
  });
  const url = server.resolvedUrls!.local[0];
  await page.goto(url + 'teach/#home');
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill(topic);
  if (plan.choose) await page.getByRole('radio', { name: plan.choose }).click();
  await page.getByRole('button', { name: 'Create roadmap', exact: true }).last().click();
  await page.getByRole('button', { name: 'Start teaching', exact: true }).last().click();
  return { server, turns, url };
}
/** Where an object's group has been moved to, from its transform. */
export async function placed(page: Page, id: string) {
  const t = (await page.locator('[data-object="' + id + '"]').getAttribute('transform')) ?? '';
  const [, x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t) ?? [];
  return [Number(x), Number(y)] as const;
}
