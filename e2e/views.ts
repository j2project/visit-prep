import type { Page } from '@playwright/test';

export interface View {
  name: string;
  path: string;
  go?: (page: Page) => Promise<void>;
}

export const keep = (page: Page) => page.getByRole('button', { name: /^(Right|Follow up): / });
/** Keeps every sentence and finishes the visit. */
export async function finish(page: Page) {
  // Counting doesn’t wait for the page, so wait until this visit is on screen.
  await keep(page).first().waitFor();
  while (await keep(page).count()) await keep(page).first().click();
  await page.getByRole('button', { name: 'Mark ready' }).click();
}
export async function reword(page: Page, sentence: RegExp, text: string) {
  await page.getByRole('button', { name: sentence }).click();
  await page.getByLabel('Your wording').fill(text);
}

export const VIEWS: readonly View[] = [
  { name: 'Morning', path: '/' },
  {
    name: 'Records disagree',
    path: '/#/visit/marisol',
    go: async (p) => {
      await p.getByRole('button', { name: /^Right: Blood pressure/ }).click();
      await p.getByRole('button', { name: /What the patient reports/ }).click();
    },
  },
  { name: 'Missing tests', path: '/#/visit/lena' },
  {
    name: 'Clear chart, records not used',
    path: '/#/visit/walter',
    go: (p) => p.getByText('Records it didn’t use (1)').click(),
  },
  {
    name: 'Reword',
    path: '/#/visit/marisol',
    go: (p) => reword(p, /^Reword: The order/, 'Takes metformin 10,000 mg twice a day.'),
  },
  {
    name: 'Your words',
    path: '/#/visit/marisol',
    go: async (p) => {
      await reword(p, /^Reword: The order/, 'Takes metformin 1,000 mg twice a day.');
      await p.getByRole('button', { name: 'Save my wording' }).click();
    },
  },
  {
    name: 'Leave out',
    path: '/#/visit/marisol',
    go: (p) => p.getByRole('button', { name: /^Leave out: The last A1c/ }).click(),
  },
  { name: 'Visit ready', path: '/#/visit/amir', go: finish },
];
