import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

// 詳細を開いたときに左へ出す縮めた一覧。見出しの「一覧に戻る」と「絞り込み」を画面ごとに確かめる。
const lists = [
  {
    variant: 'feedback',
    story: 'pages-feedback-詳細-components-feedbackcompactlist--default',
    name: 'フィードバック',
    listPath: '/feedback',
    filter: '絞り込みシート',
  },
  {
    variant: 'recruitments',
    story: 'pages-recruitments-詳細-components-recruitmentcompactlist--default',
    name: '募集',
    listPath: '/recruitments',
    filter: '絞り込みのダイアログ',
  },
  {
    variant: 'history',
    story: 'pages-sessions-履歴の詳細-components-historycompactlist--default',
    name: '過去のセッション',
    listPath: '/sessions/history',
    filter: '絞り込みシート',
  },
  {
    variant: 'sessions',
    story: 'pages-sessions-詳細-components-sessioncompactlist--default',
    name: 'セッション',
    listPath: '/sessions',
    filter: null,
  },
] as const;

for (const list of lists) {
  test(
    `${list.name}の縮めた一覧は一覧へ戻るリンクを出し、${list.filter ?? '絞り込みシート'}を開閉できる`,
    {
      tag: [
        `@case:storybook-compact-list-header-${list.variant}`,
        `@variant:${list.variant}-1920`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await openStory(page, list.story);
      const compact = page.getByRole('navigation', {
        name: list.name,
        exact: true,
      });
      const backLink = compact.getByRole('link', {
        name: '一覧に戻る',
        exact: true,
      });
      await expect(backLink).toBeVisible();
      const href = await backLink.getAttribute('href');
      expect(new URL(href ?? '', 'http://localhost').pathname).toBe(
        list.listPath,
      );

      const filterButton = compact.getByRole('button', { name: /^絞り込み/ });
      if (list.filter === null) {
        await expect(filterButton).toHaveCount(0);
        return;
      }
      const sheet = page.getByRole('dialog', { name: '絞り込み', exact: true });

      // 開いている間は背後が隠れる。Esc で閉じると、シート側の開閉の通知でボタンの状態が戻る
      await filterButton.click();
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(filterButton).toHaveAttribute('aria-expanded', 'false');

      // 下のボタンでも閉じて一覧へ戻れる
      await filterButton.click();
      await expect(sheet).toBeVisible();
      await sheet
        .getByRole('button', { name: /^(一覧に戻る|\d+件を表示)$/ })
        .click();
      await expect(sheet).toBeHidden();
    },
  );
}

// CIの変更影響分析と部分選択を実測するための実験用コメント。
