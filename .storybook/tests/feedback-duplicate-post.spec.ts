import { expect, test } from '@playwright/test';

const viewports = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

for (const { variant, viewport } of viewports) {
  test(
    `直前の投稿とほぼ同じで送れなかったとき、入力を残したまま直前の投稿を新しいタブで開ける（${viewport.width}px）`,
    {
      tag: [
        '@case:storybook-feedback-duplicate-post',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(viewport);
      await page.goto(
        '/iframe.html?id=blocks-feedbackmodal--duplicate-post&viewMode=story',
      );
      // 送信は Story の play が行う
      const alert = page.getByRole('alert').filter({
        hasText: '直前の投稿とほぼ同じ内容です。',
      });
      await expect(alert).toBeVisible({ timeout: 30_000 });
      const link = alert.getByRole('link', {
        name: '募集一覧でシステムを2つ選ぶと、1件も出なくなる （新しいタブで開く）',
        exact: true,
      });
      // Storybook はリンクの移動を止めるので、行き先と開き方の指定を確かめる
      await expect(link).toHaveAttribute(
        'href',
        '/feedback/01KDTB0000000000000000000A',
      );
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener');
      await expect(link).toBeInViewport();
      await expect(
        page.getByRole('textbox', { name: /^タイトル/ }),
      ).toHaveValue('検索条件を保存したい');
    },
  );
}
