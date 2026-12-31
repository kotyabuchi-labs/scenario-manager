import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const openPage = async (page: Page, size = desktop) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.goto(
    '/iframe.html?id=blocks-scenarioquicksearchprovider--default&viewMode=story',
  );
  await expect(
    page.getByRole('heading', { name: 'メモの編集', exact: true }),
  ).toBeVisible({ timeout: 30_000 });
};

const quickSearch = (page: Page) =>
  page.getByRole('dialog', { name: 'シナリオを検索', exact: true });
const searchInput = (page: Page) =>
  quickSearch(page).getByRole('combobox', { name: 'シナリオ名', exact: true });
const options = (page: Page) => quickSearch(page).getByRole('option');
const memo = (page: Page) =>
  page.getByRole('textbox', { name: 'メモ', exact: true });

test(
  'キーボードだけで検索を開き、選んで詳細へ移れる',
  {
    tag: [
      '@case:storybook-scenario-quick-search-keyboard',
      '@variant:keyboard-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openPage(page);

    await test.step('入力欄から Ctrl+K で開き、Esc で元の入力欄に戻る', async () => {
      await memo(page).focus();
      await page.keyboard.press('Control+k');
      await expect(searchInput(page)).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(quickSearch(page)).toHaveCount(0);
      await expect(memo(page)).toBeFocused();
    });

    await test.step('↓で2行目を選ぶ', async () => {
      await page.keyboard.press('Control+k');
      await searchInput(page).fill('深海');
      await expect(options(page)).toHaveCount(6);
      await expect(options(page).first()).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await page.keyboard.press('ArrowDown');
      await expect(options(page).nth(1)).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(searchInput(page)).toBeFocused();
    });

    await test.step('Enter で、選んだ行の詳細へ移る', async () => {
      await page.keyboard.press('Enter');
      await expect(quickSearch(page)).toHaveCount(0);
      await expect(page.getByTestId('move-tracker')).toHaveAttribute(
        'data-moved-to',
        '/scenarios/01HQ41CKSEARCH000000000002',
      );
    });

    await test.step('低い画面でも、選んだ行が見えるところまでスクロールする', async () => {
      await page.setViewportSize({ width: 1920, height: 360 });
      await page.keyboard.press('Control+k');
      await searchInput(page).fill('深海');
      await expect(options(page)).toHaveCount(6);
      await expect(options(page).last()).not.toBeInViewport();
      for (let i = 0; i < 5; i += 1) {
        await page.keyboard.press('ArrowDown');
      }
      await expect(options(page).last()).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(options(page).last()).toBeInViewport({ ratio: 0.9 });
    });
  },
);

test(
  '保存していない変更があるときは、移る前に確認が出て、取りやめると残る',
  {
    tag: [
      '@case:storybook-scenario-quick-search-leave',
      '@variant:leave-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openPage(page);
    const tracker = page.getByTestId('move-tracker');
    const confirm = page.getByRole('alertdialog', {
      name: '保存していない変更があります',
      exact: true,
    });
    await memo(page).fill('書きかけ');

    for (const [index, href] of [
      [0, '/scenarios/01HQ41CKSEARCH000000000001'],
      [5, '/scenarios?q=%E6%B7%B1%E6%B5%B7'],
    ] as const) {
      await memo(page).focus();
      await page.keyboard.press('Control+k');
      await searchInput(page).fill('深海');
      await options(page).nth(index).click();
      await expect(confirm).toBeVisible();
      await expect(quickSearch(page)).toHaveCount(0);
      await expect(tracker).not.toHaveAttribute('data-moved-to', href);
      if (index === 0) {
        await page.keyboard.press('Escape');
        await expect(confirm).toHaveCount(0);
        await expect(memo(page)).toBeFocused();
        await expect(memo(page)).toHaveValue('書きかけ');
        await expect(tracker).toHaveAttribute('data-moved-to', '');
      } else {
        await confirm
          .getByRole('button', { name: '変更を捨てて移動', exact: true })
          .click();
        await expect(tracker).toHaveAttribute('data-moved-to', href);
      }
    }
  },
);

for (const [variant, size] of [
  ['menu-1920', desktop],
  ['menu-390', mobile],
] as const) {
  test(
    `メニューの「シナリオ検索」から開き、閉じるとメニューのボタンに戻る（${size.width}px）`,
    {
      tag: [
        '@case:storybook-scenario-quick-search-menu',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openPage(page, size);
      const menu = page.getByRole('button', {
        name: 'メニューを開く',
        exact: true,
      });
      await menu.click();
      await page
        .getByRole('button', { name: 'シナリオ検索', exact: true })
        .click();
      await expect(searchInput(page)).toBeFocused();
      await searchInput(page).fill('深海');
      await expect(options(page)).toHaveCount(6);

      // 結果が増えても、ダイアログは画面の中に収まる
      const box = await quickSearch(page).boundingBox();
      if (box === null) throw new Error('ダイアログの位置を取得できません');
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);

      await page.keyboard.press('Escape');
      await expect(quickSearch(page)).toHaveCount(0);
      await expect(menu).toBeFocused();
      await expect(page.getByTestId('move-tracker')).toHaveAttribute(
        'data-moved-to',
        '',
      );
    },
  );
}
