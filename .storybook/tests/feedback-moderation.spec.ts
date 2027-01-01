import { expect, test } from '@playwright/test';

import { finishMockActions, pauseMockActions } from './pauseMockActions';

import type { Page } from '@playwright/test';

const viewports = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

const openStory = async (
  page: Page,
  id: string,
  viewport: { width: number; height: number },
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

for (const { variant, viewport } of viewports) {
  const suffix = variant === 'mobile' ? '-mobile' : '';

  test(
    `運営が理由を書いて投稿の削除を確定でき、閉じると入力が空に戻る（${viewport.width}px）`,
    {
      tag: [
        '@case:storybook-feedback-moderator-delete',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await openStory(page, 'pages-feedback-詳細--as-moderator', viewport);
      const open = page.getByRole('button', {
        name: 'このフィードバックを削除',
        exact: true,
      });
      const dialog = page.getByRole('alertdialog', {
        name: 'フィードバックを削除しますか？',
        exact: true,
      });
      const reason = dialog.getByRole('textbox', { name: /^削除の理由/ });
      const typed = dialog.getByRole('textbox', {
        name: '確認のため「削除する」と入力してください',
        exact: true,
      });
      // 送信中は名前に読み込み中の表示が加わるため、部分一致で探す。
      const submit = dialog.getByRole('button', { name: /削除する/ });

      await test.step('キャンセルで閉じると、理由と確認の入力が空に戻る', async () => {
        await open.click();
        await expect(reason).toBeFocused();
        await expect(reason).toHaveAccessibleDescription('0 / 500');
        await reason.fill('書きかけの理由');
        await expect(reason).toHaveAccessibleDescription('7 / 500');
        await typed.fill('削除する');
        await dialog
          .getByRole('button', { name: 'キャンセル', exact: true })
          .click();
        await expect(dialog).toBeHidden();

        await open.click();
        await expect(reason).toHaveValue('');
        await expect(typed).toHaveValue('');
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
      });

      await test.step('理由を書かずに確定すると、理由を求める', async () => {
        await typed.fill('削除する');
        await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
        await submit.click();
        await expect(
          dialog.getByText('削除の理由を入力してください', { exact: true }),
        ).toBeVisible();
        await expect(reason).toBeFocused();
      });

      await test.step('理由を書いて確定すると、送信中になり、終わると削除を知らせる', async () => {
        await reason.fill('個人の連絡先が書かれていたため');
        await expect(
          dialog.getByText('削除の理由を入力してください', { exact: true }),
        ).toBeHidden();
        await pauseMockActions(page);
        await submit.click();
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        await finishMockActions(page);
        await expect(
          page.getByText('フィードバックを削除しました', { exact: true }),
        ).toBeVisible();
      });
    },
  );

  test(
    `一覧から削除の記録へ移り、記録を読んで一覧へ戻れる（${viewport.width}px）`,
    {
      tag: [
        '@case:storybook-feedback-deletions',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await test.step('運営の一覧に、削除の記録へのリンクがある', async () => {
        await openStory(
          page,
          `pages-feedback-一覧--moderator${suffix}`,
          viewport,
        );
        await expect(
          page.getByRole('link', { name: '削除の記録', exact: true }),
        ).toHaveAttribute('href', '/feedback/deletions');
      });

      await test.step('記録に、元の投稿と理由が出て、一覧へ戻れる', async () => {
        await openStory(
          page,
          `pages-feedback-削除の記録--${variant === 'mobile' ? 'mobile' : 'default'}`,
          viewport,
        );
        const log = page.getByRole('region', {
          name: '削除の記録',
          exact: true,
        });
        await expect(log.getByRole('article')).toHaveCount(3);
        await expect(
          log.getByText('試しに送ったもので、中身が無かったため', {
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          log.getByRole('link', { name: '一覧に戻る', exact: true }),
        ).toHaveAttribute('href', '/feedback');
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(viewport.width);
      });

      await test.step('読み込み中は、案内を状態として知らせる', async () => {
        await openStory(
          page,
          `pages-feedback-削除の記録--loading${suffix}`,
          viewport,
        );
        const status = page.getByRole('status', {
          name: '読み込み中',
          exact: true,
        });
        await expect(status).toBeVisible();
        await expect(
          status.locator(':scope > [inert][aria-hidden="true"]'),
        ).toBeVisible();
        await expect(
          page.getByRole('link', { name: '一覧に戻る', exact: true }),
        ).toHaveAttribute('href', '/feedback');
      });

      await test.step('取得できなかったときも、一覧へ戻れる', async () => {
        await openStory(
          page,
          `pages-feedback-削除の記録--failed${suffix}`,
          viewport,
        );
        await expect(page.getByRole('alert')).toHaveText(
          /削除の記録を取得できませんでした/,
        );
        await expect(
          page.getByRole('link', { name: '一覧に戻る', exact: true }),
        ).toHaveAttribute('href', '/feedback');
      });
    },
  );
}
