import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, story: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(
    `/iframe.html?id=${encodeURIComponent(`pages-settings-アプリ設定-components-withdrawaldialog--${story}`)}&viewMode=story`,
  );
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
  return page.getByRole('alertdialog', { name: '退会しますか？' });
};

for (const { story, viewport, variant } of [
  {
    story: 'many-sessions',
    viewport: { width: 1280, height: 800 },
    variant: 'layout-1280',
  },
  {
    story: 'many-sessions-mobile',
    viewport: { width: 390, height: 844 },
    variant: 'layout-390',
  },
]) {
  test(
    `退会の確認は、セッションが多くても、変わることだけがスクロールする（${variant}）`,
    {
      tag: [
        '@case:storybook-settings-withdrawal-scroll',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      const dialog = await openStory(page, story);
      await expect(dialog).toBeVisible();
      const body = dialog.getByRole('group', { name: '退会で変わること' });
      const fixed = [
        dialog.getByRole('heading', { name: '退会しますか？' }),
        dialog.getByText('中止 12件'),
        dialog.getByRole('textbox'),
        dialog.getByRole('button', { name: 'キャンセル' }),
        dialog.getByRole('button', { name: '退会する' }),
      ];
      const positions = () =>
        Promise.all(fixed.map((locator) => locator.boundingBox()));
      const last = body.getByRole('listitem').last();

      await expect(last).not.toBeInViewport();
      for (const locator of fixed) {
        await expect(locator).toBeInViewport({ ratio: 1 });
      }
      const before = await positions();

      await body.focus();
      await page.keyboard.press('End');

      await expect(last).toBeInViewport({ ratio: 1 });
      expect(await positions()).toEqual(before);
    },
  );
}

for (const { viewport, variant } of [
  { viewport: { width: 1280, height: 800 }, variant: 'operate-1280' },
  { viewport: { width: 390, height: 844 }, variant: 'operate-390' },
]) {
  const opener = (page: Page) =>
    page.getByRole('button', { name: '退会する', exact: true });

  test(
    `退会の確認は、失敗しても入力を保ち、閉じて開き直すと空に戻る（${variant}）`,
    {
      tag: [
        '@case:storybook-settings-withdrawal-operate',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      const dialog = await openStory(page, 'failed');
      await expect(dialog.getByRole('alert')).toHaveText(
        '退会できませんでした',
      );
      const field = dialog.getByRole('textbox');
      await expect(field).toHaveValue('退会する');
      const submit = dialog.getByRole('button', { name: '退会する' });
      await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
      for (const link of await dialog.getByRole('link').all()) {
        await expect(link).toHaveAttribute(
          'href',
          /^\/sessions\/[0-9A-Z]{26}$/,
        );
      }

      await dialog.getByRole('button', { name: 'キャンセル' }).click();
      await expect(dialog).toBeHidden();
      await expect(opener(page)).toBeFocused();

      await opener(page).click();
      await expect(field).toBeFocused();
      await expect(field).toHaveValue('');
      await expect(submit).toHaveAttribute('aria-disabled', 'true');
      await expect(dialog.getByRole('alert')).toBeHidden();
    },
  );

  test(
    `セッションを読み込めないと、閉じることも読み込み直すこともできる（${variant}）`,
    {
      tag: [
        '@case:storybook-settings-withdrawal-load',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      const waiting = page.getByRole('dialog', { name: '退会' });
      await openStory(page, 'loading');
      await expect(waiting).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(waiting).toBeHidden();
      await expect(opener(page)).toBeFocused();

      const dialog = await openStory(page, 'load-failed');
      await expect(waiting.getByRole('alert')).toHaveText(
        'セッションを読み込めませんでした',
      );
      await expect(waiting.getByRole('textbox')).toHaveCount(0);
      await waiting.getByRole('button', { name: '再試行' }).click();
      await expect(dialog.getByRole('textbox')).toBeFocused();
    },
  );
}
