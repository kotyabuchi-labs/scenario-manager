import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

/** 画面の端からナビまでの余白 */
const SIDE_MARGIN = 16;
/** 押す範囲の下限 */
const MIN_TAP_SIZE = 44;

const tabs = [
  { story: 'blocks-bottomnav--home-page', label: 'ホーム' },
  { story: 'blocks-bottomnav--default', label: 'シナリオ' },
  { story: 'blocks-bottomnav--sessions-page', label: 'セッション' },
  { story: 'blocks-bottomnav--signed-in', label: '募集' },
] as const;

const openStory = async (page: Page, id: string) => {
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await expect(
    page.getByRole('navigation', { name: 'モバイルナビゲーション' }),
  ).toBeVisible({ timeout: 30_000 });
  // 幅が動いている途中の値を読まないようにする
  await page.addStyleTag({
    content: '*, *::before, *::after { transition: none !important; }',
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('下のナビの部品が表示されていません');
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};

const expectSameHeight = async (nav: Locator, button: Locator) => {
  const [navBox, buttonBox] = await Promise.all([boxOf(nav), boxOf(button)]);
  expect(buttonBox.y).toBeCloseTo(navBox.y, 0);
  expect(buttonBox.bottom).toBeCloseTo(navBox.bottom, 0);
  expect(buttonBox.width).toBeCloseTo(buttonBox.height, 0);
};

for (const width of [320, 375, 430]) {
  test(
    `下のナビは幅${width}pxで、どのタブを選んでも左右の余白をそろえて収まる`,
    {
      tag: [
        '@case:storybook-bottom-nav-layout',
        `@variant:four-tabs-${width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize({ width, height: 568 });
      const nav = page.getByRole('navigation', {
        name: 'モバイルナビゲーション',
      });
      const button = page.getByRole('button', { name: 'メニューを開く' });

      for (const { story, label } of tabs) {
        await test.step(`${label}を選んでいるとき`, async () => {
          await openStory(page, story);

          const [navBox, buttonBox] = await Promise.all([
            boxOf(nav),
            boxOf(button),
          ]);
          expect(navBox.x).toBeCloseTo(SIDE_MARGIN, 0);
          expect(width - buttonBox.right).toBeCloseTo(SIDE_MARGIN, 0);
          expect(navBox.right).toBeLessThan(buttonBox.x);
          await expectSameHeight(nav, button);

          const links = nav.getByRole('link');
          await expect(links).toHaveCount(tabs.length);
          for (const link of await links.all()) {
            const box = await boxOf(link);
            expect(Math.round(box.width)).toBeGreaterThanOrEqual(MIN_TAP_SIZE);
            expect(Math.round(box.height)).toBeGreaterThanOrEqual(MIN_TAP_SIZE);
            expect(box.x).toBeGreaterThanOrEqual(navBox.x);
            expect(box.right).toBeLessThanOrEqual(navBox.right);
          }

          const active = nav.getByRole('link', { name: label, exact: true });
          await expect(active).toHaveAttribute('aria-current', 'page');
          const [activeBox, labelBox, capsuleBox] = await Promise.all([
            boxOf(active),
            boxOf(active.getByText(label, { exact: true })),
            boxOf(nav.locator(':scope > [aria-hidden="true"]')),
          ]);
          // 白いカプセルは選んでいるタブに重なり、名前はその左右の中央に収まる
          expect(Math.abs(capsuleBox.x - activeBox.x)).toBeLessThan(1);
          expect(Math.abs(capsuleBox.right - activeBox.right)).toBeLessThan(1);
          const left = labelBox.x - activeBox.x;
          const right = activeBox.right - labelBox.right;
          expect(left).toBeGreaterThan(4);
          expect(Math.abs(left - right)).toBeLessThan(1);
        });
      }

      await test.step('クイック操作のメニューが画面に収まる', async () => {
        await button.click();
        const menu = await boxOf(
          page.getByRole('region', { name: 'クイック操作' }),
        );
        expect(menu.x).toBeGreaterThanOrEqual(SIDE_MARGIN);
        expect(width - menu.right).toBeCloseTo(SIDE_MARGIN, 0);
        await page.keyboard.press('Escape');
        await expect(button).toBeVisible();
      });

      await test.step('読み進めて縮んだ形でも、名前が収まり高さがそろう', async () => {
        await page.evaluate(() =>
          window.scrollTo({ top: 200, behavior: 'instant' }),
        );
        const tab = nav.getByRole('link', { name: '募集（メニューを広げる）' });
        await expect(tab).toBeVisible();
        await expect(nav.getByRole('link')).toHaveCount(1);
        const [tabBox, labelBox] = await Promise.all([
          boxOf(tab),
          boxOf(tab.getByText('募集', { exact: true })),
        ]);
        expect(Math.round(tabBox.height)).toBeGreaterThanOrEqual(MIN_TAP_SIZE);
        expect(labelBox.right).toBeLessThan(tabBox.right);
        await expectSameHeight(nav, button);
      });
    },
  );
}
