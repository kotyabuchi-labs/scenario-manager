import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const devices = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 }, suffix: '' },
  {
    variant: 'mobile',
    viewport: { width: 390, height: 844 },
    suffix: '-mobile',
  },
] as const;

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

for (const { variant, viewport, suffix } of devices) {
  test(
    `プライバシーポリシーと、そこへ移るリンクを${viewport.width}pxで表示する`,
    {
      tag: [
        '@case:storybook-privacy-page',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);

      await test.step('未ログインで開く', async () => {
        await openStory(
          page,
          `pages-privacy-プライバシーポリシー--guest${suffix}`,
        );
        const main = page.getByRole('main');
        await expect(
          main.getByRole('heading', {
            level: 1,
            name: 'プライバシーポリシー',
            exact: true,
          }),
        ).toBeVisible();
        const collected = main.getByRole('region', {
          name: '取得する情報',
          exact: true,
        });
        await expect(collected.getByRole('listitem').first()).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(viewport.width);

        const mail = main
          .getByRole('region', { name: 'お問い合わせ窓口', exact: true })
          .getByRole('link');
        await expect(mail).toHaveAttribute('href', /^mailto:[^@\s]+@[^@\s]+$/);
        await mail.scrollIntoViewIfNeeded();
        await expect(mail).toBeInViewport();
      });

      await test.step('サービスについてのリンク', async () => {
        await openStory(page, `pages-about-サービスについて--guest${suffix}`);
        const link = page.getByRole('main').getByRole('link', {
          name: 'プライバシーポリシーを見る',
          exact: true,
        });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', '/privacy');
      });

      await test.step('トップのフッターのリンク', async () => {
        await openStory(page, `pages-landing-トップ--guest${suffix}`);
        const link = page.getByRole('contentinfo').getByRole('link', {
          name: 'プライバシーポリシー',
          exact: true,
        });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', '/privacy');
      });

      await test.step('アプリ設定のリンク', async () => {
        await openStory(page, `pages-settings-アプリ設定--default${suffix}`);
        const link = page
          .getByRole('main')
          .getByRole('link', { name: 'プライバシーポリシー', exact: true });
        await expect(link).toHaveAttribute('href', '/privacy');
        await link.scrollIntoViewIfNeeded();
        await expect(link).toBeInViewport();
      });
    },
  );
}
