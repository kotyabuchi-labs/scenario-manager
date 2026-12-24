import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
};

test(
  'フィードバック詳細でコメントを送り、運営は管理者設定を保存し、重複は統合先へ案内する',
  {
    tag: [
      '@case:storybook-feedback-detail-card-actions',
      '@variant:feedback-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('コメントを送ると入力欄が空に戻る', async () => {
      await openStory(page, 'pages-feedback-詳細--as-user');
      const comment = page.getByRole('textbox', { name: 'コメント' });
      await expect(comment).toBeVisible({ timeout: 30_000 });
      await comment.fill('同じ不具合が起きました');
      await page.getByRole('button', { name: /コメントする/ }).click();
      await expect(comment).toHaveValue('', { timeout: 15_000 });
    });

    await test.step('運営が管理者設定を保存する', async () => {
      await openStory(page, 'pages-feedback-詳細--as-moderator');
      const admin = page.getByRole('region', { name: '管理者設定' });
      await expect(admin).toBeVisible({ timeout: 30_000 });
      const save = admin.getByRole('button', { name: /保存/ });
      // 保存中の表示は 0.8 秒で消える。押したあとに見に行くと、遅い環境では消えてから見ることがあるので、
      // 押す前から描画のたびに見張る
      const saving = page.waitForFunction(() =>
        [...document.querySelectorAll('button[aria-disabled="true"]')].some(
          (button) => button.textContent === '保存中...',
        ),
      );
      await save.click();
      await saving;
      await expect(admin.getByText('保存しました')).toBeVisible({
        timeout: 15_000,
      });
      await expect(save).toHaveText('保存');
      await expect(save).toHaveAttribute('aria-disabled', 'false');
    });

    await test.step('重複のフィードバックから統合先の詳細へのリンクを出す', async () => {
      await openStory(page, 'pages-feedback-詳細--duplicate');
      const merged = page.getByRole('link', { name: '統合先を見る' });
      await expect(merged).toBeVisible({ timeout: 30_000 });
      await expect(merged).toHaveAttribute('href', /^\/feedback\/[^/?#]+/);
    });
  },
);

test(
  'シナリオ詳細の次回の開催から、そのセッションの詳細へのリンクを出す',
  {
    tag: [
      '@case:storybook-scenario-next-session-link',
      '@variant:scenario-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--default');
    const next = page.getByRole('region', { name: '次回の開催' });
    await expect(next).toBeVisible({ timeout: 30_000 });
    await expect(next.getByRole('link')).toHaveAttribute(
      'href',
      /^\/sessions\/[^/]+$/,
    );
  },
);
