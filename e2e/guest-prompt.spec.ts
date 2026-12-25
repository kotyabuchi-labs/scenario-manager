import { expect, test } from '@playwright/test';

test.describe('未ログイン操作の認証案内', () => {
  test(
    '個人セッションのログイン案内を開閉できる',
    {
      tag: [
        '@case:redesign-guest-personal-sessions-login',
        '@variant:open-close',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/sessions');
      await expect(
        page.getByText('参加予定を確認するにはログインが必要です'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'ログイン / 新規登録' }).click();

      const dialog = page.getByRole('dialog', { name: 'ログイン / 新規登録' });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        '参加予定を確認するにはログインが必要です',
      );
      await expect(page).toHaveURL(/\/sessions$/);

      const viewport = page.viewportSize();
      if (viewport && viewport.width < 768) {
        await expect
          .poll(async () => {
            const box = await dialog.boundingBox();
            return box
              ? Math.abs(box.y + box.height - viewport.height)
              : Infinity;
          })
          .toBeLessThan(2);
      }

      await page.getByRole('button', { name: 'あとで' }).click();
      await expect(dialog).not.toBeVisible();
    },
  );
});
