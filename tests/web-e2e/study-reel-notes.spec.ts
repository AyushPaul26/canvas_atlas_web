import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'vite';

// The end of a session in the live demo: Save opens "Before you go", which makes an interactive reel or colourful
// notes from the lesson. The AI writes the study pack; when it cannot, the pack is built from the lesson itself.
// The server side (instructions, repairs, memory) is tested in apps/api/test/demo-tutor.test.ts.
const account = {
  id: 'demo',
  name: 'Live demo',
  provider: 'Groq',
  granted: true,
  planAvailable: false,
  tutor: true,
  eventReplay: true,
  liveEvents: true,
  models: [{ id: 'groq', name: 'Free open model (Groq)', image: false }],
  local: true,
  hostedVoice: false,
  keys: [],
  storage: false,
};
const pack = {
  title: 'Adding fractions',
  summary: 'Fractions add once their pieces are the same size.',
  ideas: [
    {
      title: 'Same-size pieces',
      points: ['Cut both strips into sixths.', 'Then count the pieces.'],
      term: 'common denominator',
      meaning: 'a piece size both fractions share',
    },
    { title: 'Add only the tops', points: ['3/6 + 2/6 = 5/6.'] },
  ],
  watch: [
    { mistake: 'You added the bottoms: 1/2 + 1/3 = 2/5.', fix: 'Make the pieces the same size, then add the tops.' },
  ],
  quiz: [
    {
      question: 'What is 1/2 + 1/3?',
      options: ['5/6', '2/5', '1/6'],
      answer: 0,
      why: 'Three sixths and two sixths make five sixths.',
    },
  ],
  next: 'Try 1/4 + 1/6.',
};

async function session(page: Page, study: () => object | number) {
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  const asked: { task: string; prompt: string; context: string }[] = [];
  await page.route('**/api/capabilities*', (route) =>
    route.fulfill({ json: { login: false, local: false, demo: true, account } }),
  );
  await page.route('**/api/class', (route) =>
    route.fulfill({
      json: { enabled: true, current: null, batch: { name: 'Demo' }, mastery: 2, students: [], common: [] },
    }),
  );
  await page.route('**/api/ai', (route) => {
    const body = route.request().postDataJSON();
    asked.push(body);
    const answer = study();
    return typeof answer === 'number'
      ? route.fulfill({ status: answer, json: { message: 'The free AI model is busy right now.', code: 'busy-ai' } })
      : route.fulfill({ json: answer });
  });
  // A short Fractions lesson with one wrong answer, then Save.
  await page.goto(server.resolvedUrls!.local[0] + 'teach/#home');
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Fractions');
  await page.getByRole('button', { name: 'Create roadmap' }).click();
  await page.getByRole('button', { name: 'Start teaching' }).last().click();
  await page.getByLabel('Your answer').fill('2/5');
  await page.getByRole('button', { name: 'Check answer' }).last().click();
  await expect(page.getByLabel('Your answer')).toHaveValue('');
  await page
    .getByRole('button', { name: /Save progress|Save & exit/ })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: 'Before you go' })).toBeVisible();
  return { server, asked };
}

test('save a session as colourful notes and a sixty second reel written by the AI', async ({ page }) => {
  test.setTimeout(120000);
  const { server, asked } = await session(page, () => ({
    study: pack,
    modelUse: { requested: 'groq', reported: 'openai/gpt-oss-120b' },
  }));
  try {
    await page.getByRole('button', { name: /Generate colourful notes/ }).click();
    const notes = page.getByRole('dialog', { name: 'Colourful notes: Adding fractions' });
    await expect(notes.getByRole('heading', { name: 'Adding fractions' })).toBeVisible();
    // The AI was asked once, with the lesson record: the student's own wrong answer is in it.
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ task: 'study', model: 'groq', prompt: 'Adding fractions' });
    expect(asked[0].context).toContain('2/5');
    await expect(notes.getByRole('heading', { name: 'Watch out' })).toBeVisible();
    await expect(notes.getByText('You added the bottoms: 1/2 + 1/3 = 2/5.')).toBeVisible();
    await expect(notes.getByText('common denominator')).toBeVisible();
    await expect(notes.getByText(/^[a-c]\) 5\/6\./)).toBeVisible();
    await expect(notes.getByText('Written by AI (openai/gpt-oss-120b) from your lesson · Canvas Atlas')).toBeVisible();

    // From the notes to the reel: opening, the step on its own moving board, the mistake, the check, the whole story.
    await notes.getByRole('button', { name: 'Watch the reel' }).click();
    const reel = page.getByRole('dialog', { name: 'Lesson reel: Adding fractions' });
    await expect(reel.locator('.reelBars button')).toHaveCount(5);
    await expect(reel.getByText(/ \/ 1:00/)).toBeVisible();
    // The clock runs by itself, and the film moves on without a click.
    await expect(reel.locator('.film')).toHaveAttribute('data-shot', 'teach', { timeout: 20000 });
    await expect(reel.getByRole('heading', { name: 'Same-size pieces' })).toBeVisible();
    const stage = reel.locator('.filmStage[data-on="yes"]');
    await expect(stage).toBeVisible();
    // Taking hold of the picture pauses the film; the student decides when it goes on.
    await stage.dispatchEvent('pointerdown');
    await expect(reel.locator('.film')).toHaveClass(/exploring/);
    const held = await reel.locator('.reelTime').textContent();
    await page.waitForTimeout(1500);
    expect(await reel.locator('.reelTime').textContent()).toBe(held);
    await reel.getByRole('button', { name: 'Continue the reel' }).click();
    await page.keyboard.press('ArrowRight');
    await expect(reel.getByText('Make the pieces the same size, then add the tops.').first()).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(reel.getByRole('heading', { name: 'What is 1/2 + 1/3?' })).toBeVisible();
    await reel.getByRole('button', { name: /5\/6/ }).click();
    await expect(reel.getByText('Correct! Three sixths and two sixths make five sixths.')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(reel.locator('.film')).toHaveAttribute('data-shot', 'story');
    await page.keyboard.press('ArrowRight');
    await expect(reel.getByText('1/1')).toBeVisible();
    await expect(reel.getByText('Try 1/4 + 1/6.')).toBeVisible();
    await expect(reel.getByRole('button', { name: 'Save as a video' })).toBeVisible();
    await reel.getByRole('button', { name: 'Done' }).click();

    // The session ends on its review, where both can be opened again without asking the AI twice.
    await expect(page.getByRole('heading', { name: 'What you worked out.' })).toBeVisible();
    await page.getByRole('button', { name: '60-second reel' }).click();
    await expect(page.getByRole('dialog', { name: 'Lesson reel: Adding fractions' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Lesson reel: Adding fractions' })).toHaveCount(0);
    expect(asked).toHaveLength(1);
  } finally {
    await server.close();
  }
});

test('when the AI cannot write them, the reel and notes come from the lesson itself', async ({ page }) => {
  test.setTimeout(120000);
  const { server, asked } = await session(page, () => 429);
  try {
    await page.getByRole('button', { name: /Generate the 60-second reel/ }).click();
    const reel = page.getByRole('dialog', { name: 'Lesson reel: Adding fractions' });
    await expect(reel).toBeVisible();
    expect(asked.map((a) => a.task)).toEqual(['study']);
    await reel.getByRole('button', { name: 'Close the reel' }).click();
    await expect(page.getByRole('heading', { name: 'What you worked out.' })).toBeVisible();
    await page.getByRole('button', { name: 'Colourful notes' }).click();
    const notes = page.getByRole('dialog', { name: 'Colourful notes: Adding fractions' });
    // The student's real answer, and no invented quiz options.
    await expect(notes.getByText('You answered “2/5”')).toBeVisible();
    await expect(notes.getByText('Made from your lesson by Canvas Atlas')).toBeVisible();
    await expect(notes.locator('.notesOptions')).toHaveCount(0);
  } finally {
    await server.close();
  }
});
