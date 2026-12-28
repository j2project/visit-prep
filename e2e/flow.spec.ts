import { expect, test } from '@playwright/test';

test('only checked sentences reach the note', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const note = page.getByRole('region', { name: 'Your note' });
  await expect(note.getByRole('button', { name: 'Copy note' })).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: /^Right: The last A1c/ }).click();
  await page.getByRole('button', { name: /^Wrong: Blood pressure/ }).click();
  await expect(note).toContainText('7.9%');
  await expect(note).not.toContainText('142 over 88');
  await expect(page).toHaveTitle('Marisol V.: 2 of 4 checked | Visit Prep');
});

test('on a phone, a source opens over the summary and focus comes back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const mark = page.getByRole('button', { name: 'Source 2: What the patient reports' });
  await mark.click();
  await expect(page.getByRole('dialog')).toContainText('1,000 mg twice a day');
  await page.keyboard.press('Escape');
  await expect(mark).toBeFocused();
});
