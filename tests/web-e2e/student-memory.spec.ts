import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { createServer } from 'vite';

// The student-memory screens of the connected (personal) classroom. The class API is answered inside the test
// browser; the memory logic behind it is tested against a fake Geniffy in apps/api/test/class-memory.test.ts and
// against the real service in apps/api/test/geniffy.live.test.ts.
test('choose a student, start where memory says they went wrong, and see mastery in the class view', async ({ page }) => {
  test.setTimeout(120000);
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  try {
    await server.listen();
    const url = server.resolvedUrls!.local[0];
    // ATLAS_SHOTS=<folder> saves screenshots of each screen, for checking the design or preparing a demo.
    const shot = (name: string) =>
      process.env.ATLAS_SHOTS ? page.screenshot({ path: process.env.ATLAS_SHOTS + '/' + name + '.png' }) : undefined;
    const riya = { id: 'a1b2c3d4e5f6', name: 'Riya (test)', created: 1 };
    let current: typeof riya | null = null;
    const students: (typeof riya)[] = [];
    const attempts: { goal: { kind: string; value: number }; answer: string }[] = [];
    let mastered = false;
    const overview = () => ({
      enabled: true,
      current,
      batch: { name: 'Demo batch' },
      mastery: 2,
      students: students.map((s) => ({
        ...s,
        open: mastered ? [] : [{ id: 'fractions.add-denominators', label: 'Adds the denominators', since: '2026-12-15', wrong: 1, streak: 0 }],
        mastered: mastered ? [{ id: 'fractions.add-denominators', label: 'Adds the denominators', on: '2026-12-17', correction: 'done' }] : [],
      })),
      common: [
        {
          id: 'fractions.add-denominators',
          label: 'Adds the denominators',
          topic: 'fractions',
          open: mastered ? [] : ['Riya (test)'],
          mastered: mastered ? ['Riya (test)'] : [],
        },
      ],
    });
    await page.route('**/api/capabilities*', (route) => route.fulfill({ json: { login: true, local: true, account: null } }));
    await page.route('**/api/class', (route) => route.fulfill({ json: overview() }));
    await page.route('**/api/class/students', (route) => {
      students.push(riya);
      return route.fulfill({ json: riya });
    });
    await page.route('**/api/class/select', (route) => {
      current = riya;
      return route.fulfill({ json: riya });
    });
    await page.route('**/api/memory/session', (route) =>
      route.fulfill({
        json: {
          student: riya,
          briefing: 'Open misconception in fractions, first seen on 2026-12-15: the student adds the bottom numbers.',
          recall: {
            misconception: 'fractions.add-denominators',
            label: 'Adds the denominators',
            problem: '1/2 + 1/3',
            answer: '2/5',
            said: 'I added the tops and the bottoms',
            when: '15 December',
          },
        },
      }),
    );
    await page.route('**/api/memory/attempt', (route) => {
      const body = route.request().postDataJSON();
      attempts.push(body);
      const right = attempts.filter((a) => !/2\/8/.test(a.answer)).length;
      mastered = right >= 2;
      return route.fulfill({
        json: /2\/8/.test(body.answer)
          ? { result: 'retry', misconception: { id: 'fractions.add-denominators', label: 'Adds the denominators' }, mastered: [], open: [] }
          : { result: 'correct', mastered: mastered ? [{ id: 'fractions.add-denominators', label: 'Adds the denominators' }] : [], open: [] },
      });
    });

    await page.goto(url + 'teach/#home');
    await page.getByRole('button', { name: 'Choose who is learning' }).click();
    await page.getByLabel('Test student name').fill('Riya (test)');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText('Learning now · Stop')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'Learning as Riya (test)' })).toBeVisible();

    // Return and retrieve: the roadmap and the first words come from what memory recalled.
    await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Fractions');
    await page.getByRole('button', { name: 'Create roadmap' }).click();
    await expect(page.getByText(/Atlas remembers from 15 December: you wrote 1\/2 \+ 1\/3 = 2\/5/)).toBeVisible();
    await shot('1-roadmap-remembers');
    await page.getByRole('button', { name: 'Start teaching' }).last().click();
    await expect(page.getByText('Last time you wrote 1/2 + 1/3 = 2/5. Let’s test it: what is 1/4 + 1/4?')).toBeVisible();
    await expect(page.getByText('Atlas remembers · Riya (test)')).toBeVisible();
    await shot('2-lesson-opens-on-the-mistake');

    // Save: every answer goes to memory with the student's words; the server names the misconception.
    const answer = async (text: string) => {
      await page.getByLabel('Your answer').fill(text);
      await page.getByRole('button', { name: 'Check answer' }).last().click();
    };
    await answer('2/8');
    await expect(page.getByText('Noted a misconception: Adds the denominators.')).toBeVisible();
    await shot('3-misconception-noted');
    await answer('1/2 because two quarters make a half');
    await expect(page.getByText('Saved this answer (right).')).toBeVisible();
    await page.getByRole('button', { name: 'Next goal' }).click();
    await answer('1/2');
    // Continue: two right answers retire the misconception.
    await expect(page.getByText('Mastered: Adds the denominators. It will stop coming up.')).toBeVisible();
    await shot('4-mastered');
    expect(attempts.map((a) => [a.goal.kind, a.goal.value, a.answer])).toEqual([
      ['fraction', 2, '2/8'],
      ['fraction', 2, '1/2 because two quarters make a half'],
      ['fraction', 3, '1/2'],
    ]);

    // The teacher's view of the batch.
    await page.goto(url + 'teach/#class');
    await expect(page.getByRole('heading', { name: 'My class.' })).toBeVisible();
    const row = page.getByRole('row', { name: /Adds the denominators/ });
    await expect(row).toContainText('Riya (test)');
    await expect(row.getByRole('cell').nth(2)).toContainText('1');
    await page.getByText('Riya (test)', { exact: false }).last().click();
    await shot('5-class-view');
  } finally {
    await server.close();
  }
});
