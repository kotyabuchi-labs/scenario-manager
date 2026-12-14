import { expect, test } from '@playwright/test';

/**
 * R2 の画像を配信する API の、ストレージに触れずに決まる応答を確かめる。
 * `next start` には R2 が無いため、取得の成功と失敗は route の単体テストで確かめる。
 */
test.describe('画像の配信 API（未ログイン）', () => {
  test(
    'アイコンの配信は形式に合わないキーを 404 で断る',
    {
      tag: [
        '@case:guest-avatar-invalid-key',
        '@variant:invalid-key',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/');
      for (const path of [
        '/api/avatars/not-an-avatar.png',
        '/api/avatars/01ARZ3NDEKTSV4RRFFQ69G5FAV/not-a-hash.png',
        `/api/avatars/01ARZ3NDEKTSV4RRFFQ69G5FAV/${'0'.repeat(32)}.svg`,
      ]) {
        const response = await page.request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(404);
        expect(await response.body(), path).toHaveLength(0);
      }
    },
  );

  test(
    'スクリーンショットの配信は未ログインを 401 で断る',
    {
      tag: [
        '@case:guest-feedback-screenshot-login',
        '@variant:login-required',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/');
      const response = await page.request.get(
        `/api/feedback/screenshots/feedback-screenshots/1700000000000-${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}.png`,
        { maxRedirects: 0 },
      );
      expect(response.status()).toBe(401);
      expect(await response.json()).toEqual({ error: 'ログインが必要です' });
    },
  );
});
