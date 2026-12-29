import { expect, test } from '@playwright/test';

import { pauseMockActions } from './pauseMockActions';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

const expectNoHorizontalOverflow = async (page: Page) => {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(sizes.content).toBeLessThanOrEqual(sizes.viewport + 1);
};

for (const width of [320, 390, 600, 1280]) {
  test(
    `詳細の目次と操作ボタンが${width}px幅で収まる`,
    { tag: ['@case:scenario-detail-responsive', `@variant:width-${width}`] },
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openStory(
        page,
        'pages-scenarios-詳細-components-scenariodetailpanel--default',
      );
      const heading = page.getByRole('heading', { level: 1 });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveCSS('font-size', '32px');
      await expect(heading).toHaveCSS('font-weight', '700');
      const article = page.getByRole('article');
      const favorite = article.getByRole('button', {
        name: 'お気に入り',
        exact: true,
      });
      const createSession = article.getByRole('link', {
        name: 'このシナリオで募集する',
        exact: true,
      });
      await expect(favorite).toBeInViewport();
      await expect(createSession).toBeInViewport();
      if (width < 920) {
        await expect(
          page.getByRole('button', { name: '目次', exact: true }),
        ).toBeVisible();
      } else {
        await expect(
          page.getByRole('navigation', { name: '目次', exact: true }),
        ).toBeVisible();
      }
      await expectNoHorizontalOverflow(page);
    },
  );
}

test(
  'モバイルでも検索を入力・実行・リセットできる',
  { tag: ['@case:scenario-search-reset', '@variant:mobile'] },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openStory(
      page,
      'pages-scenarios-一覧-components-scenariolistpanel--default',
    );
    // 検索欄は補完の候補を出すため combobox になっている。
    const search = page.getByRole('combobox', { name: 'フリーワード検索' });
    await search.fill('検索に一致しない固有語');
    await expect(search).toHaveValue('検索に一致しない固有語');
    await search.press('Enter');
    await expect(
      page.getByText('検索結果：0件', { exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: '条件をリセット', exact: true })
      .click();
    await expect(search).toHaveValue('');
    await expect(page.getByText('検索結果：0件', { exact: true })).toHaveCount(
      0,
    );
    await expectNoHorizontalOverflow(page);
  },
);

test(
  '1360pxの2ペインで左の絞り込みを重ねて開ける',
  { tag: ['@case:scenario-two-pane', '@variant:minimum-width'] },
  async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await openStory(page, 'pages-scenarios-詳細--without-aside');

    const list = page.getByRole('region', {
      name: 'シナリオ一覧',
      exact: true,
    });
    const detail = page.getByRole('region', {
      name: 'シナリオ詳細',
      exact: true,
    });
    await expect(list).toBeVisible();
    await expect(detail).toBeVisible();
    const listBounds = await list.evaluate((element) => {
      const { right, width } = element.getBoundingClientRect();
      return { right, width };
    });
    const detailLeft = await detail.evaluate(
      (element) => element.getBoundingClientRect().left,
    );
    expect(listBounds.right).toBeLessThan(detailLeft);
    expect(listBounds.width).toBeGreaterThanOrEqual(280);
    expect(listBounds.width).toBeLessThanOrEqual(330);
    await expect(
      list.getByRole('link', { name: '一覧に戻る', exact: true }),
    ).toBeVisible();
    await expect(
      detail.getByRole('button', { name: '目次', exact: true }),
    ).toBeVisible();
    await expect(
      detail.getByRole('navigation', { name: '目次', exact: true }),
    ).toHaveCount(0);

    await expect(
      list.getByRole('link', { name: /海辺の町の怪奇譚/ }),
    ).toHaveAttribute('aria-current', 'page');

    const trigger = list.getByRole('button', { name: '絞り込み', exact: true });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: '絞り込み' });
    // 見出しの文字とスライダーの読み上げ用ラベルが同じ名前なので、スライダーで確かめる。
    await expect(
      dialog.getByRole('slider', { name: 'プレイ人数' }).first(),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expectNoHorizontalOverflow(page);
  },
);

test(
  'お気に入りの保存失敗を通知して再操作できる',
  { tag: ['@case:scenario-favorite-error', '@variant:save-failure'] },
  async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await openStory(
      page,
      'pages-scenarios-詳細-components-scenariodetailpanel--favorite-failure',
    );
    const favorite = page.getByRole('button', { name: 'お気に入り' });
    const errorNotice = page
      .locator('[aria-live="polite"]')
      .getByRole('heading', {
        name: 'お気に入りを保存できませんでした',
        exact: true,
      });
    for (const attempt of [1, 2]) {
      await expect(errorNotice).toHaveCount(0);
      await pauseMockActions(page);
      await favorite.click();
      await expect(favorite).toBeDisabled();
      await page.clock.resume();
      await expect(errorNotice).toBeVisible();
      await expect(favorite).toHaveAttribute('aria-pressed', 'false');
      await expect(favorite).toBeEnabled();
      if (attempt === 1)
        await page.getByRole('button', { name: '閉じる', exact: true }).click();
    }
  },
);

test(
  '空白のない長文でも詳細のタイトルが欠けない',
  { tag: ['@case:scenario-detail-long-title', '@variant:unbroken-title'] },
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await openStory(
      page,
      'pages-scenarios-詳細-components-scenariodetailpanel--long-unbroken-content',
    );
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    const sizes = await heading.evaluate((element) => {
      // ページ全体が収まっても、カードの overflow:hidden で文字が欠け得る。
      let visibleRight = document.documentElement.clientWidth;
      let ancestor = element.parentElement;
      while (ancestor) {
        if (
          ['hidden', 'clip', 'auto', 'scroll'].includes(
            getComputedStyle(ancestor).overflowX,
          )
        ) {
          visibleRight = Math.min(
            visibleRight,
            ancestor.getBoundingClientRect().right,
          );
        }
        ancestor = ancestor.parentElement;
      }
      return {
        content: element.scrollWidth,
        width: element.clientWidth,
        left: element.getBoundingClientRect().left,
        right: element.getBoundingClientRect().right,
        visibleRight,
      };
    });
    expect(sizes.content).toBeLessThanOrEqual(sizes.width + 1);
    expect(sizes.left).toBeGreaterThanOrEqual(0);
    expect(sizes.right).toBeLessThanOrEqual(sizes.visibleRight);
    await expectNoHorizontalOverflow(page);
  },
);

// CIの変更影響分析と部分選択を実測するための実験用コメント。
