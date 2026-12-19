import { test } from './preview';
import { expect, type Page } from '@playwright/test';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).last();
async function practice(page: Page, prompt = 'Square roots') {
  await page.goto('/teach/');
  await page.getByRole('textbox', { name: 'What do you want to learn?' }).fill(prompt);
  await button(page, 'Try adaptive practice').click();
  await button(page, 'Start teaching').click();
  await expect(page.getByText('Guided practice', { exact: true })).toBeVisible();
}
async function answer(page: Page, text: string) {
  await page.getByLabel('Your answer').fill(text);
  await button(page, 'Check answer').click();
}
test('A confirmed misconception changes the board. Interrupting it preserves the question and student work.', async ({
  page,
}) => {
  await practice(page);
  await answer(page, '18');
  await expect(page.getByText(/Walk me through/)).toBeVisible();
  await answer(page, 'I divided 36 by 2');
  await expect(page.getByRole('group', { name: '36 tiles in 2 rows of 18' })).toBeVisible();
  await button(page, '3 × 12').click();
  await page.getByLabel('Your answer').fill('my draft');
  await button(page, 'Quick Ask').click();
  await page.getByLabel('Ask about this step').fill('Why not two rows?');
  await button(page, 'Ask Atlas').click();
  await expect(page.getByText(/give the right total/)).toBeVisible();
  await button(page, 'Back to my work').click();
  await expect(page.getByLabel('Your answer')).toHaveValue('my draft');
  await expect(button(page, '3 × 12')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '6 × 6').click();
  await expect(page.locator('[data-tile]')).toHaveCount(36);
  await answer(page, '6 because 6 x 6 = 36');
  await button(page, 'Next goal').click();
  await answer(page, '7 m by 7 m makes 49 m²');
  await expect(page.getByText('Solved independently')).toBeVisible();
  await button(page, 'Save progress').click();
  await page.getByRole('button', { name: /Just save and exit/ }).click();
  await button(page, 'Save on this device').click();
  await expect(page.locator('.entryLink')).toHaveCount(1);
  await page.reload();
  await page.locator('.entryLink').first().click();
  await expect(page.getByText('Solved independently')).toBeVisible();
  await button(page, 'Roadmap').click();
  await button(page, 'Change topic').click();
  await button(page, 'Try adaptive practice').click();
  await expect(page.locator('.roadSteps li').first()).toContainText('Estimate a square root');
});
test('Two tabs saving the same lesson keep both versions, and both stay saved', async ({ page, context }) => {
  await practice(page, 'Square root of 81');
  await button(page, 'Save progress').click();
  await page.getByRole('button', { name: /Just save and exit/ }).click();
  await button(page, 'Save on this device').click();
  await page.locator('.entryLink').first().click();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByLabel('Your answer')).toBeVisible();
  await page.getByLabel('Your answer').fill('first tab');
  await button(page, 'Save & exit').click();
  await page.getByRole('button', { name: /Just save and exit/ }).click();
  await expect(page.locator('.entryLink')).toBeVisible();
  await other.getByLabel('Your answer').fill('second tab');
  // The second tab is told, keeps saving (it is not dropped to "this tab only"), and its version becomes a copy.
  await expect(other.getByText(/Another tab saved changes/)).toBeVisible({ timeout: 15000 });
  await expect(button(other, 'Save & exit')).toBeVisible();
  await page.reload();
  await expect(page.locator('.entryLink')).toHaveCount(2);
  await page.locator('.entryLink', { hasNotText: '(other tab)' }).click();
  await expect(page.getByLabel('Your answer')).toHaveValue('first tab');
  await button(page, 'Save & exit').click();
  await page.getByRole('button', { name: /Just save and exit/ }).click();
  await page.locator('.entryLink', { hasText: '(other tab)' }).click();
  await expect(page.getByLabel('Your answer')).toHaveValue('second tab');
});
test('Changing a parameter changes the active check on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await practice(page, 'quadratic parabola');
  const slider = page.getByLabel('Value of c');
  await slider.press('Home');
  await expect(page.getByText(/at c = -9/)).toBeVisible();
  await answer(page, '0');
  await expect(page.getByText('Solved independently')).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
});
