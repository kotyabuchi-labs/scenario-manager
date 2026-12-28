import { expect, test } from '@playwright/test';

/** ログインを始められる2つの画面と、その「ログイン」のボタン */
const SCREENS = [
  {
    title: 'トップ',
    id: 'pages-landing-トップ--login-waiting',
    login: 'Discordでログイン',
  },
  {
    title: 'アプリの共通の画面',
    id: 'layouts-mainlayoutcontent--login-waiting',
    login: 'ログイン',
  },
] as const;

test(
  'ログイン中は後ろの画面を押せず、「キャンセル」かEscapeで元の画面に戻れる',
  {
    tag: [
      '@case:storybook-login-progress-cancel',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });

    for (const { title, id, login } of SCREENS)
      for (const cancel of ['キャンセル', 'Escape'] as const)
        await test.step(`${title}で${cancel}`, async () => {
          await page.goto(
            `/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`,
          );
          const dialog = page.getByRole('dialog', {
            name: 'Discordでログイン中',
          });
          await expect(dialog).toBeVisible({ timeout: 30_000 });
          await expect(dialog).toContainText(
            '開いたウィンドウでログインを続けてください。',
          );
          const loginButton = page
            .locator('button', { hasText: login })
            .filter({ visible: true })
            .first();
          // 幕が上にあるので、後ろのボタンの位置を押しても届かない
          const box = await loginButton.boundingBox();
          if (box === null) throw new Error('ログインのボタンがありません');
          expect(
            await loginButton.evaluate(
              (button, { x, y }) =>
                button.contains(document.elementFromPoint(x, y)),
              { x: box.x + box.width / 2, y: box.y + box.height / 2 },
            ),
          ).toBe(false);
          await page.mouse.click(5, 5);
          await expect(dialog).toBeVisible();

          if (cancel === 'Escape') await page.keyboard.press('Escape');
          else await dialog.getByRole('button', { name: cancel }).click();

          await expect(dialog).toBeHidden();
          await loginButton.click({ trial: true });
        });
  },
);
