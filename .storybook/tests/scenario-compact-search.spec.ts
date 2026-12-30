import { expect, test } from '@playwright/test';

import { selectSearchExamples } from './selectSearchExamples';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

test(
  '2ペインのシナリオの縮めた一覧で、検索の候補・クリア・書き方・絞り込みを操作できる',
  {
    tag: [
      '@case:storybook-scenario-compact-search',
      '@variant:two-pane-1360',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await openStory(page, 'pages-scenarios-詳細--without-aside');
    const list = page.getByRole('region', {
      name: 'シナリオ一覧',
      exact: true,
    });

    await test.step('Escで閉じた候補は、入力欄を押すと開き直す', async () => {
      const input = list.getByRole('combobox', { name: 'フリーワード検索' });
      await input.click();
      await input.pressSequentially('is:');
      const options = page.getByRole('listbox');
      await expect(options).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(options).toBeHidden();
      await input.click();
      await expect(options).toBeVisible();

      await list.getByRole('button', { name: '検索欄をクリア' }).click();
      await expect(input).toHaveValue('');
      await expect(input).toBeFocused();
    });

    await test.step('「検索の書き方」をダイアログで開閉できる', async () => {
      const trigger = list.getByRole('button', { name: '検索の書き方' });
      const help = page.getByRole('dialog', { name: '検索の書き方' });
      await trigger.click();
      await expect(help).toBeVisible();
      await expect(
        help.getByRole('region', { name: '検索の書き方の本文' }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(help).toBeHidden();
      await selectSearchExamples(page, list);
    });

    await test.step('左の絞り込みはEscで閉じるとボタンにフォーカスが戻る', async () => {
      const trigger = list.getByRole('button', {
        name: '絞り込み',
        exact: true,
      });
      const filters = page.getByRole('dialog', { name: '絞り込み' });
      await trigger.click();
      await expect(filters).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(filters).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  },
);
