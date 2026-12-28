import type { Page } from '@playwright/test';

export interface View { name: string; path: string; go?: (page: Page) => Promise<void> }

export const VIEWS: readonly View[] = [
  { name: 'Summary', path: '/' },
  { name: 'Source open', path: '/', go: async (p) => { await p.getByRole('button', { name: /^Right: Blood pressure/ }).click(); await p.getByRole('button', { name: /What the patient reports/ }).click(); } },
];
