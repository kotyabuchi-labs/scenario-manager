import { expect, test } from '@playwright/test';

test(
  '添付画像のStoryで同じオリジンの新しいタブを開き、元のウィンドウを参照しない',
  {
    tag: [
      '@case:storybook-feedback-screenshot-popup',
      '@variant:screenshot-popup',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const story = 'pages-feedback-詳細--with-screenshot';
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(story)}&viewMode=story`,
    );
    const attachment = page
      .getByRole('region', { name: 'フィードバック詳細', exact: true })
      .getByRole('link', {
        name: 'スクリーンショットを新しいタブで開く',
        exact: true,
      });
    await expect(attachment).toBeVisible();
    const fixtureUrl = new URL('/storybook/scenario-umibe.jpg', page.url());

    const [tab] = await Promise.all([
      page.context().waitForEvent('page'),
      attachment.click(),
    ]);
    await expect(tab).toHaveURL(fixtureUrl.href);
    expect(await tab.evaluate(() => window.opener === null)).toBe(true);
  },
);
