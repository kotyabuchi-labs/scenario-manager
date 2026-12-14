import { expect, test } from '@playwright/test';

/**
 * ログイン済みでも、フィードバックで参照されていない画像は返さないことを確かめる。
 * `next start` には R2 が無いため、取得の成功と失敗は route の単体テストで確かめる。
 */
test(
  'スクリーンショットの配信はログイン済みでも参照の無いキーと形式違いを 404 で断る',
  {
    tag: [
      '@case:auth-feedback-screenshot-unreferenced',
      '@variant:unreferenced-key',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.goto('/home');
    await expect(page).toHaveURL(/\/home$/);
    for (const key of [
      // 形式は正しいが、どのフィードバックにも参照されていないキー
      `feedback-screenshots/1700000000000-${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}.png`,
      'feedback-screenshots/not-a-screenshot.png',
      'other/1700000000000.png',
    ]) {
      const response = await page.request.get(
        `/api/feedback/screenshots/${key}`,
        { maxRedirects: 0 },
      );
      expect(response.status(), key).toBe(404);
      expect(await response.body(), key).toHaveLength(0);
    }
  },
);
