import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { finish, reword } from './views';

const news = (page: Page) => page.getByRole('region', { name: 'Notifications' });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const openNote = (page: Page) => page.getByRole('tab', { name: /Your note/ }).click();
const desktop = { width: 1440, height: 900 };

test('only checked sentences reach the note, and each kind has its place', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize(desktop);
  await page.goto('/#/visit/marisol');
  await button(page, /^Right: The last A1c/).click();
  await button(page, /^Follow up: The order/).click();
  await button(page, /^Leave out: Blood pressure/).click();
  await page.getByRole('radio', { name: /The record is wrong/ }).check();
  await button(page, 'Leave it out').click();
  await expect(
    page.getByText('Say what’s wrong, so someone can correct the record.'),
  ).toBeVisible();
  await page.getByLabel('What’s wrong with it?').fill('The cuff was too small');
  await button(page, 'Leave it out').click();
  await expect(page.getByText('Your note: The cuff was too small')).toBeVisible();
  await openNote(page);
  const note = page.getByRole('tabpanel');
  await expect(note).toContainText('7.9%');
  await expect(note).toContainText('Ask which metformin dose is right.');
  await expect(note.getByRole('heading', { name: 'Records to correct' })).toBeVisible();
  await expect(note).toContainText('Still unchecked: Allergies, Kidney function.');
  await expect(page).toHaveTitle('Marisol V.: 3 of 5 checked | Visit Prep');
  await button(page, 'Copy note').click();
  await expect(news(page)).toContainText('The first lines say it isn’t finished.');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^Marisol V\., born April 9, 1968, record VP-2207/);
  expect(copied).toContain('NOT FINISHED. Still unchecked: Allergies and Kidney function.');
});

test('without a clipboard, the page says that nothing was copied', async ({ page }) => {
  // The way a browser behaves on a page without https.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
  );
  await page.setViewportSize(desktop);
  await page.goto('/#/visit/marisol');
  await button(page, /^Right: The last A1c/).click();
  await openNote(page);
  await button(page, 'Copy note').click();
  await expect(news(page)).toContainText('copy it by hand');
});

test('a visit is ready only when every sentence has an answer', async ({ page }) => {
  await page.goto('/#/visit/amir');
  await expect(button(page, 'Mark ready')).toHaveAttribute('aria-disabled', 'true');
  await finish(page);
  await expect(page.getByRole('region', { name: 'Amir D.’s summary is ready' })).toBeFocused();
  await page.getByRole('link', { name: 'The whole morning' }).click();
  await expect(page.getByRole('link', { name: /Amir D/ })).toContainText('Summary ready');
  await expect(page.getByRole('link', { name: /Amir D/ })).toContainText('2 to follow up');
  // The drawing fills this visit's point, and no other.
  const filled = await page.locator('.sunrise [data-ready] text').allTextContents();
  expect(filled).toHaveLength(1);
  await expect(page.getByRole('link', { name: /Amir D/ })).toContainText(filled[0] ?? 'no time');
  await expect(page).toHaveTitle('(3) Monday morning | Visit Prep');
});

test('rewording says whose words they are, and points at a slip in a dose', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto('/#/visit/marisol');
  await reword(page, /^Reword: The order/, '');
  await button(page, 'Save my wording').click();
  await expect(page.getByText('Write something first')).toBeVisible();
  const field = page.getByLabel('Your wording'),
    slip = page.getByText(/Not in the records behind this sentence/);
  await field.fill('Takes metformin 1,000 mcg twice a day.');
  await expect(slip).toContainText('1,000 mcg');
  await field.fill('Takes metformin 1,000 mg twice a day, confirmed by phone.');
  await expect(slip).toHaveCount(0);
  await button(page, 'Save my wording').click();
  await expect(page.locator('#card-medicine-metformin')).toBeFocused();
  await expect(page.getByText('Your words', { exact: true })).toBeVisible();
  // Editing starts from the clinician's own words, not from the draft.
  await button(page, /^Edit your words/).click();
  await expect(field).toHaveValue('Takes metformin 1,000 mg twice a day, confirmed by phone.');
  await button(page, 'Cancel').click();
  await openNote(page);
  const note = page.getByRole('tabpanel');
  await expect(note.getByRole('heading', { name: 'In the clinician’s words' })).toBeVisible();
  await expect(note).toContainText('The records still disagree');
});

test('a double-click keeps the answer, and doesn’t close a question', async ({ page }) => {
  await page.goto('/#/visit/walter');
  await button(page, /^Right: Potassium/).dblclick();
  await expect(button(page, /^Check again: Potassium/)).toBeVisible();
  await button(page, /^Check again: Potassium/).click();
  await expect(button(page, /^Right: Potassium/)).toBeVisible();
  await button(page, /^Reword: Potassium/).dblclick();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('nobody is asked what is wrong with a record that doesn’t exist', async ({ page }) => {
  await page.goto('/#/visit/amir');
  await button(page, /^Leave out: No blood pressure/).click();
  await expect(page.getByRole('radio')).toHaveCount(1);
  await expect(page.getByRole('radio')).toBeChecked();
});

test('an old result doesn’t pass for a new one', async ({ page }) => {
  await page.goto('/#/visit/lena');
  await expect(page.getByText(/was found since the levothyroxine dose changed/)).toBeVisible();
  await expect(page.getByText(/No record doesn’t mean no allergies\./)).toBeVisible();
});

test('the whole morning ends with a recap, and starting again can be undone', async ({ page }) => {
  test.setTimeout(30_000);
  await page.goto('/');
  await page.getByRole('link', { name: /Walter B/ }).click();
  for (const next of [/Marisol/, /Lena/, /Amir/]) {
    await finish(page);
    await page.getByRole('link', { name: next }).click();
  }
  await finish(page);
  await page.getByRole('link', { name: 'See the whole morning' }).click();
  await expect(page.getByRole('heading', { name: 'The morning is ready' })).toBeVisible();
  await expect(page).toHaveTitle('Monday morning | Visit Prep');
  // The drawing says the same as the list: one filled point for each visit that is ready.
  await expect(page.locator('.sunrise [data-ready]')).toHaveCount(4);
  await button(page, 'Start the morning again').click();
  await expect(page).toHaveTitle('(4) Monday morning | Visit Prep');
  await expect(page.locator('.sunrise [data-ready]')).toHaveCount(0);
  await news(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('heading', { name: 'The morning is ready' })).toBeVisible();
});

test('with motion on, the wait names each step and happens once', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.goto('/#/visit/marisol');
  await expect(page.getByText('Opening 7 records')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Draft summary' })).toBeVisible();
  await expect(page.getByText('Draft summary ready, 5 sentences.')).toBeAttached();
  await page.getByRole('link', { name: 'The whole morning' }).click();
  await page.getByRole('link', { name: /Marisol/ }).click();
  await expect(page.getByRole('heading', { name: 'Draft summary' })).toBeVisible({ timeout: 1200 });
  await context.close();
});

test('on a wide screen, the keyboard can go to a source and back', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto('/#/visit/marisol');
  await button(page, 'Source 2: What the patient reports').press('Enter');
  await expect(page.getByRole('tabpanel')).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('1,000 mg twice a day');
  await button(page, 'Back to the sentence').press('Enter');
  await expect(page.locator('#card-medicine-metformin')).toBeFocused();
  // A smaller window must not open the phone's sheet by itself.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('on a phone, a source opens over the summary and focus comes back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/visit/marisol');
  const mark = button(page, 'Source 2: What the patient reports');
  await mark.click();
  await expect(page.getByRole('dialog')).toContainText('1,000 mg twice a day');
  await page.keyboard.press('Escape');
  await expect(mark).toBeFocused();
});

test('an old link says so', async ({ page }) => {
  await page.goto('/#/visit/nobody');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('That visit isn’t here');
});
