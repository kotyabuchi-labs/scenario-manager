import { expect } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const SEARCH_EXAMPLES = [
  '図書館',
  'author:霧島',
  'tags:ホラー,短編',
  'system:エモクロアTRPG,シノビガミ',
  'players:3-4',
  'time:-3',
  'is:fav',
  'is:played',
  'is:unplayed',
  '-tags:ホラー',
  'ホラー players:4',
  'author:"霧島 あお"',
];

/** 「検索の書き方」の例を順に押し、検索欄に入ってフォーカスが移ることを確かめる。 */
export const selectSearchExamples = async (page: Page, scope: Locator) => {
  const input = scope.getByRole('combobox', { name: 'フリーワード検索' });
  const help = page.getByRole('dialog', { name: '検索の書き方' });
  for (const example of SEARCH_EXAMPLES) {
    await scope.getByRole('button', { name: '検索の書き方' }).click();
    await help.getByRole('button', { name: example, exact: true }).click();
    await expect(help).toBeHidden();
    await expect(input).toHaveValue(example);
    await expect(input).toBeFocused();
    // 候補の一覧を閉じてから、次の例を開く
    await page.keyboard.press('Escape');
  }
};
