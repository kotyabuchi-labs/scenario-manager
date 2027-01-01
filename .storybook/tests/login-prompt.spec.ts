import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const DEVICES = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

/** ログインの案内を開ける2つの画面 */
const SCREENS = [
  { title: 'トップ', id: 'pages-landing-トップ--guest' },
  { title: 'アプリの共通の画面', id: 'layouts-mainlayoutcontent--guest' },
] as const;

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
};

for (const { variant, viewport } of DEVICES) {
  test(
    `ログインの案内から規約とポリシーを新しいタブで開け、Escapeで閉じて元の画面に戻れる（${viewport.width}px）`,
    {
      tag: [
        '@case:storybook-login-prompt',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);

      for (const { title, id } of SCREENS) {
        await test.step(title, async () => {
          await openStory(page, id);
          const login = page
            .getByRole('banner')
            .getByRole('button', { name: 'ログイン', exact: true })
            .filter({ visible: true });
          await login.click();
          const dialog = page.getByRole('dialog', {
            name: 'ログイン / 新規登録',
            exact: true,
          });
          await expect(dialog).toBeVisible();

          for (const [name, href] of [
            ['利用規約 （新しいタブで開く）', '/terms'],
            ['プライバシーポリシー （新しいタブで開く）', '/privacy'],
          ] as const) {
            const link = dialog.getByRole('link', { name, exact: true });
            await expect(link).toBeInViewport();
            await expect(link).toHaveAttribute('href', href);
            await expect(link).toHaveAttribute('target', '_blank');
          }

          await page.keyboard.press('Escape');
          await expect(dialog).toBeHidden();
          await login.click({ trial: true });
          await expect(login).toBeFocused();
        });
      }
    },
  );
}
