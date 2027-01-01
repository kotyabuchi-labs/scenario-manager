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

      await page.getByRole('button', { name: '閉じる' }).click();
      await expect(dialog).not.toBeVisible();
    },
  );

  test(
    'ログインの案内から、選んだログイン方法の認可へ進む',
    {
      tag: [
        '@case:guest-login-provider-choice',
        '@variant:guest',
        '@binding:main',
      ],
    },
    async ({ page, context }) => {
      // 外部の認可画面へは出さず、要求の内容だけを確かめる。
      await context.route('**/auth/v1/authorize**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<title>authorize</title>',
        }),
      );
      const isMobile = (page.viewportSize()?.width ?? 0) < 768;

      const choices = [
        {
          path: '/',
          open: 'ログイン',
          choice: 'Googleで続ける',
          provider: 'google',
        },
        {
          path: '/sessions',
          open: 'ログイン / 新規登録',
          choice: 'Discordで続ける',
          provider: 'discord',
        },
        {
          path: '/sessions',
          open: 'ログイン / 新規登録',
          choice: 'Googleで続ける',
          provider: 'google',
        },
      ];

      for (const { path, open, choice, provider } of choices) {
        await test.step(`${path} の案内で「${choice}」を押す`, async () => {
          await page.goto(path);
          await page.getByRole('button', { name: open, exact: true }).click();

          const request = context.waitForEvent('request', (r) =>
            r.url().includes('/auth/v1/authorize'),
          );
          const popup = isMobile ? null : page.waitForEvent('popup');
          await page
            .getByRole('dialog', { name: 'ログイン / 新規登録', exact: true })
            .getByRole('button', { name: choice, exact: true })
            .click();

          const url = new URL((await request).url());
          expect(url.searchParams.get('provider')).toBe(provider);
          expect(url.searchParams.get('redirect_to')).toMatch(
            /\/auth\/callback$/,
          );
          if (popup) {
            // PC はポップアップで開き、元の画面は残る。
            await (await popup).close();
            await expect(page).toHaveURL(path);
          } else {
            await expect(page).toHaveURL(
              (u) => u.pathname === '/auth/v1/authorize',
            );
          }
        });
      }
    },
  );
});
