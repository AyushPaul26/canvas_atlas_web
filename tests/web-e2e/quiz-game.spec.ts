import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'vite';

// The quiz game and the mistake memory, as a learner on this device meets them: a wrong answer wilts the plant and is
// remembered with the belief behind it; the map shows it; the next lesson is planned with it in view; a warm-up and
// the next game bring it back until it is mastered. The class (Geniffy) side is tested in
// apps/api/test/mistake-memory.test.ts.
const account = {
  id: 'owner', name: 'Learner', granted: true, planAvailable: false, tutor: true, eventReplay: true, liveEvents: true,
  models: [{ id: 'fixture', name: 'Fixture', image: false }], local: true, hostedVoice: false, keys: [], storage: false,
};
const modelUse = { requested: 'fixture', reported: 'fixture' };
const belief = 'Plants take in oxygen to make their food.';
const gas = (target?: string) => ({
  kind: 'choose', concept: 'What plants take in', question: 'What should you give the leaf so it can make food?', why: 'Carbon dioxide carries the carbon that becomes sugar.',
  options: [
    { text: 'Carbon dioxide', icon: '💨', happens: 'The leaf drinks in carbon dioxide and a new leaf opens.' },
    { text: 'Oxygen', icon: '🫧', happens: 'With only oxygen the plant has nothing to build sugar from. It wilts.', belief },
  ],
  answer: 0, ...(target ? { target } : {}),
});
const game = (target?: string) => ({
  title: 'Save the plant', world: 'plant', mission: 'Keep the plant alive until it flowers.', win: 'Your plant is in full flower!',
  rounds: [
    gas(target),
    { kind: 'choose', concept: 'Energy', question: 'What powers a leaf?', why: 'Light gives the energy.', options: [{ text: 'Sunlight', icon: '☀️', happens: 'It glows.' }, { text: 'Soil', icon: '🟤', happens: 'It droops.', belief: 'Plants eat soil.' }, { text: 'Moonlight', icon: '🌙', happens: 'It droops.', belief: 'Plants feed at night.' }], answer: 0 },
    { kind: 'order', concept: 'The path to sugar', question: 'Put the path to sugar in order.', items: [{ text: 'Light arrives', icon: '☀️' }, { text: 'Water splits', icon: '💧' }, { text: 'Sugar forms', icon: '🍬' }], why: 'Light first splits water, then sugar is built.' },
  ],
  flash: [
    { text: 'Leaves take in carbon dioxide.', fact: true },
    { text: 'Plants eat soil.', fact: false },
    { text: 'Light powers a leaf.', fact: true },
    { text: 'Leaves take in only oxygen.', fact: false },
  ],
});

async function classroom(page: Page) {
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url)),
    mode: 'connected',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  const asked: { task: string; prompt: string; context: string }[] = [];
  await page.route('**/api/capabilities*', (r) => r.fulfill({ json: { login: true, local: true, account } }));
  await page.route('**/api/class', (r) => r.fulfill({ json: { enabled: false } }));
  await page.route('**/api/ai', (r) => {
    const input = r.request().postDataJSON();
    asked.push(input);
    if (input.task === 'outline')
      return r.fulfill({
        json: {
          outline: { title: 'Photosynthesis', subject: 'Biology', reason: 'Start with the leaf.', goals: ['What a leaf takes in', 'What light does', 'What the plant makes'].map((title) => ({ title, objective: title + '.', evidence: 'Says it.', kind: 'open', value: 1, minutes: 3 })) },
          modelUse,
        },
      });
    if (input.task === 'game') return r.fulfill({ json: { game: game(JSON.parse(input.context).mistakes?.find((m: { believed: string }) => m.believed === belief)?.id), modelUse } });
    if (input.task === 'ask') return r.fulfill({ json: { text: 'Oxygen leaves the leaf; carbon dioxide goes in.' } });
    const answer = input.command.event.kind === 'answer';
    return r.fulfill({
      contentType: 'application/x-ndjson',
      body: JSON.stringify({
        result: {
          reply: {
            action: answer ? 'demonstrate' : 'explain', cues: [{ say: answer ? 'Look at the arrows into the leaf.' : 'A leaf makes its own food.' }], question: 'Where does a plant get its food?', verdict: answer ? 'retry' : 'unassessed', why: 'To see it.',
            ...(answer ? { mistake: { concept: 'Where food is made', believed: 'Roots suck ready-made food out of the soil.', fix: 'Leaves make the food; roots bring water.' } } : {}),
          },
          modelUse, key: input.command.key, revision: input.command.revision + 1,
        },
      }) + '\n',
    });
  });
  await page.goto(server.resolvedUrls!.local[0] + 'teach/#home');
  return { server, asked };
}
const lesson = async (page: Page, topic: string) => {
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill(topic);
  await page.getByRole('button', { name: 'Create roadmap' }).click();
  await expect(page.getByRole('heading', { name: 'Photosynthesis.' })).toBeVisible();
};
const shot = (page: Page, name: string) => (process.env.ATLAS_SHOTS ? page.waitForTimeout(1500).then(() => page.screenshot({ path: process.env.ATLAS_SHOTS + '/' + name + '.png' })) : undefined);

test('a wrong answer wilts the plant, is remembered, shapes the next lesson and is mastered', async ({ page }) => {
  test.setTimeout(150000);
  const { server, asked } = await classroom(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await lesson(page, 'Photosynthesis');
    await expect(page.getByText('Before you start')).toHaveCount(0);
    await page.getByRole('button', { name: 'Start teaching' }).last().click();
    // In the lesson: the teacher names the belief behind a wrong answer, and it is kept.
    await page.getByLabel('Your answer').fill('From the soil through its roots');
    await page.getByRole('button', { name: 'Check answer' }).last().click();
    await expect(page.getByText('Atlas will remember this: Where food is made.')).toBeVisible();

    await page.getByRole('button', { name: /Save/ }).first().click();
    await page.getByRole('button', { name: /Play the quiz game/ }).click();
    const quiz = page.getByRole('dialog', { name: 'Quiz game: Save the plant' });
    await expect(quiz.getByText('Keep the plant alive until it flowers.')).toBeVisible();
    await shot(page, 'quiz-1-start');
    await quiz.getByRole('button', { name: 'Play' }).click();
    await shot(page, 'quiz-2-question');
    await quiz.getByRole('button', { name: 'Oxygen' }).click();
    // The world shows what the answer does, and the belief is put beside what is true.
    await expect(quiz.getByText('It wilts.', { exact: false })).toBeVisible();
    await expect(quiz.locator('.world.down')).toBeVisible();
    await expect(quiz.locator('.muddle.laugh')).toBeVisible();
    await expect(quiz.getByText(belief)).toBeVisible();
    await expect(quiz.getByText('Carbon dioxide carries the carbon that becomes sugar.')).toBeVisible();
    await shot(page, 'quiz-3-wilted');
    await quiz.getByLabel('Ask Atlas about this question').fill('But do plants not breathe oxygen?');
    await quiz.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(quiz.getByText('Oxygen leaves the leaf; carbon dioxide goes in.')).toBeVisible();
    expect(JSON.parse(asked.at(-1)!.context)).toMatchObject({ studentAnswered: 'Oxygen', studentWasRight: false });
    await quiz.getByRole('button', { name: 'Bring the plant back' }).click();
    await expect(quiz.locator('.world.idle[role=img]')).toBeVisible();
    // A clue takes one wrong card away. Then the answer is dragged into the world; let go elsewhere, it goes back.
    await quiz.getByRole('button', { name: 'Use a clue (1 left)' }).click();
    await expect(quiz.locator('.gameCards button:disabled')).toHaveCount(1);
    await shot(page, 'quiz-3b-bubbles');
    const sun = (await quiz.getByRole('button', { name: 'Sunlight' }).boundingBox())!,
      world = (await quiz.locator('.gameStage').boundingBox())!;
    const from = [sun.x + sun.width / 2, sun.y + sun.height / 2] as const;
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 30, from[1] + 12, { steps: 4 });
    await page.mouse.up();
    await expect(quiz.getByRole('heading', { name: 'What powers a leaf?' })).toBeVisible();
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(world.x + world.width / 2, world.y + world.height / 2, { steps: 8 });
    await expect(quiz.getByText('Drop it here')).toBeVisible();
    await shot(page, 'quiz-3c-drag');
    await page.mouse.up();
    await quiz.getByRole('button', { name: 'Next' }).click();
    for (const step of ['Light arrives', 'Water splits', 'Sugar forms']) await quiz.locator('.gameCards').getByRole('button', { name: step }).click();
    await expect(quiz.getByText('2 in a row!')).toBeVisible();
    await quiz.getByRole('button', { name: 'Next' }).click();
    // The missed question comes back before the end. Right straight after being told is not yet mastery.
    await expect(quiz.getByText('Second chance')).toBeVisible();
    await quiz.getByRole('button', { name: 'Carbon dioxide' }).click();
    await expect(quiz.getByText('Muddle beaten!')).toBeVisible();
    await shot(page, 'quiz-3d-beaten');
    // The bonus round: three right, one slip, which is shown but not added to the mistakes.
    await quiz.getByRole('button', { name: 'Bonus round' }).click();
    await quiz.getByRole('button', { name: /Start the clock/ }).click();
    const facts = game().flash.filter((card) => card.fact).map((card) => card.text);
    for (let i = 0; i < 4; i++) {
      await expect(quiz.getByText(i + 1 + ' of 4')).toBeVisible();
      const fact = facts.includes((await quiz.locator('.bonusCard p').textContent())!);
      if (i === 0) await shot(page, 'quiz-3e-bonus');
      if (i === 1) await page.keyboard.press(fact ? 'ArrowRight' : 'ArrowLeft');
      else await quiz.getByRole('button', { name: fact === (i !== 2) ? 'Fact' : 'Myth' }).click();
      if (i === 2) await expect(quiz.getByText('Not quite.', { exact: false })).toBeVisible();
    }
    await expect(quiz.getByText('Bonus round: 3 right, +75 points.')).toBeVisible();
    await expect(quiz.getByRole('img', { name: '1 of 10 world stickers collected' })).toBeVisible();
    await expect(quiz.getByText('Your plant is in full flower!')).toBeVisible();
    await expect(quiz.getByText('2 of 3 right first time')).toBeVisible();
    await shot(page, 'quiz-4-end');

    // The map: the topic, its ideas, and both mistakes waiting.
    await expect(quiz.getByRole('button', { name: 'My mistake map' })).toBeVisible();
    // A new game of the same lesson has a score to beat: 60 with a clue, 125 for two in a row, 50 on the second
    // chance and 75 in the bonus round.
    await quiz.getByRole('button', { name: 'New questions' }).click();
    await expect(quiz.getByText('Your best: 310 points')).toBeVisible();
    await quiz.getByRole('button', { name: 'Leave the game' }).click();
    await page.goto(page.url().replace(/#.*/, '#mistakes'));
    await expect(page.getByRole('heading', { name: 'My mistake map.' })).toBeVisible();
    await expect(page.locator('.mistakeCounts')).toContainText('2 to fix');
    await expect(page.locator('.mistakeCard')).toHaveCount(2);
    await shot(page, 'quiz-5-map');
    await page.getByRole('button', { name: 'Mistake: ' + belief }).click();
    await expect(page.locator('.mistakeCard')).toHaveCount(1);
    await expect(page.locator('.mistakeCard')).toContainText('Carbon dioxide carries the carbon');

    // The next lesson on the topic is planned with the mistakes in view, and offers to fix them first.
    await page.getByRole('button', { name: 'Start teaching', exact: true }).first().click();
    await expect(page.getByRole('button', { name: '2 mistakes to fix' })).toBeVisible();
    await lesson(page, 'How do plants make food in photosynthesis?');
    const plan = JSON.parse(asked.findLast((a) => a.task === 'outline')!.context);
    expect(plan.mistakes.map((m: { believed: string }) => m.believed)).toContain(belief);
    const card = page.getByRole('region', { name: 'From your past mistakes' });
    await expect(card).toContainText(belief);
    await shot(page, 'quiz-6-before-lesson');
    await card.getByRole('button', { name: /Warm up/ }).click();
    const warm = page.getByRole('dialog', { name: /Quiz game/ });
    await warm.getByRole('button', { name: 'Play' }).click();
    await expect(warm.getByText('From your past mistakes')).toBeVisible();
    for (let i = 0; i < 2; i++) {
      // Each question is about one of the two mistakes; the right answers are known by their words.
      await warm.locator('.gameCards button').filter({ hasText: /^(💨)?Carbon dioxide$|Leaves make the food/ }).click();
      await expect(warm.getByText('1 of 2 right answers to master it', { exact: false })).toBeVisible();
      await warm.getByRole('button', { name: /Next|Finish/ }).click();
    }
    await expect(warm.getByText('Where you are improving')).toBeVisible();
    await warm.getByRole('button', { name: 'Done' }).click();

    // The teacher sees them on every turn, and a second right answer another time masters one.
    await page.getByRole('button', { name: 'Start teaching' }).last().click();
    await expect.poll(() => asked.at(-1)!.task).toBe('turn');
    expect(JSON.parse(asked.at(-1)!.context).mistakes).toHaveLength(2);
    await expect(page.getByText('A leaf makes its own food.').first()).toBeVisible();
    await page.getByRole('button', { name: /Save/ }).first().click();
    await page.getByRole('button', { name: /Play the quiz game/ }).click();
    const last = page.getByRole('dialog', { name: 'Quiz game: Save the plant' });
    await last.getByRole('button', { name: 'Play' }).click();
    await expect(last.locator('.muddle.fight')).toBeVisible();
    await expect(last.getByText('From your past mistakes')).toBeVisible();
    await page.keyboard.press(((await last.locator('.gameCards button').first().textContent()) ?? '').includes('Carbon') ? '1' : '2');
    await expect(last.getByText('Mistake mastered! “What plants take in” will stop coming up.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(last).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await server.close();
  }
});

test('the quiz game works without AI, and fits a phone', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 780 });
  const { server } = await classroom(page);
  await page.unroute('**/api/capabilities*');
  await page.route('**/api/capabilities*', (r) => r.fulfill({ json: { login: false, local: true, account: null } }));
  try {
    await page.reload();
    await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill('Fractions');
    await page.getByRole('button', { name: 'Create roadmap' }).click();
    await page.getByRole('button', { name: 'Start teaching' }).last().click();
    await page.getByRole('button', { name: /Save/ }).first().click();
    await page.getByRole('button', { name: /Play the quiz game/ }).click();
    const quiz = page.getByRole('dialog', { name: /Quiz game/ });
    await quiz.getByRole('button', { name: 'Play' }).click();
    await expect(quiz.locator('.world-bridge[role=img]')).toBeVisible();
    await expect(quiz.getByRole('heading', { name: 'What is 1/2 + 1/3?' })).toBeVisible();
    await shot(page, 'quiz-7-phone');
    await quiz.getByRole('button', { name: '2/5' }).click();
    await expect(quiz.getByText('add the tops and add the bottoms', { exact: false })).toBeVisible();
    await expect(quiz.getByText('Atlas will remember this', { exact: false })).toBeVisible();
    await shot(page, 'quiz-8-phone-wrong');
    expect(await quiz.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await quiz.getByRole('button', { name: 'Leave the game' }).click();
    await page.goto(server.resolvedUrls!.local[0] + 'teach/#home');
  } finally {
    await server.close();
  }
});
