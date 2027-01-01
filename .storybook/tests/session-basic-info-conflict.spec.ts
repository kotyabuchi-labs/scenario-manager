import { expect, test } from '@playwright/test';

const STORY =
  'pages-sessions-詳細-components-basicinfosection--conflicted' as const;

test(
  'ほかの人が先に編集していたとき、確認してから入力を捨てて最新の内容を読み込める',
  {
    tag: [
      '@case:storybook-session-basic-info-conflict',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(STORY)}&viewMode=story`,
    );
    const reload = page.getByRole('button', { name: '最新の内容を読み込む' });
    const dialog = page.getByRole('alertdialog', {
      name: '変更を保存せずに読み込みますか？',
    });
    await expect(reload).toBeVisible({ timeout: 30_000 });

    // Esc で閉じても「キャンセル」で閉じても、入力は残り、開いたボタンに戻る
    for (const close of [
      () => page.keyboard.press('Escape'),
      () =>
        dialog.getByRole('button', { name: 'キャンセル', exact: true }).click(),
    ]) {
      await reload.click();
      await expect(dialog).toBeVisible();
      await close();
      await expect(dialog).toHaveCount(0);
      await expect(reload).toBeFocused();
    }

    await reload.click();
    await dialog.getByRole('button', { name: '読み込む', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(reload).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: '基本情報を編集' }),
    ).toBeVisible();
  },
);
