import { expect, test } from '@playwright/test';

test(
  'トップのヘッダーとフッターに、公開ページとフィードバックへのリンクを表示する',
  {
    tag: ['@case:storybook-landing-links', '@variant:desktop', '@binding:main'],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(
      `/iframe.html?id=${encodeURIComponent('pages-landing-トップ--guest')}&viewMode=story`,
    );

    for (const { area, links } of [
      {
        area: page.getByRole('navigation', { name: 'サイト内', exact: true }),
        links: [
          ['シナリオを探す', '/scenarios'],
          ['募集を見る', '/recruitments'],
          ['できること', '#features'],
          ['サービスについて', '/about'],
        ],
      },
      {
        area: page.getByRole('navigation', { name: 'フッター', exact: true }),
        links: [
          ['サービスについて', '/about'],
          ['権利表記', '/about#sec-copyright'],
          ['フィードバック', '/feedback'],
        ],
      },
    ] as const) {
      for (const [name, href] of links) {
        const link = area.getByRole('link', { name, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', href);
      }
    }
    // 「できること」の移り先が、同じページにある
    await expect(page.locator('#features')).toHaveCount(1);
  },
);
