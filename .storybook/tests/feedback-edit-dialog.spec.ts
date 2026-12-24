import { expect, test } from '@playwright/test';

import { authorFeedback } from '../../src/app/(main)/feedback/__mocks__/feedbackMocks';

test(
  '作者が編集を閉じ、削除確認をキャンセルすると入力が初期化される',
  {
    tag: [
      '@case:storybook-feedback-author-dialog-dismissal',
      '@variant:author-dialogs-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const story = 'pages-feedback-詳細--as-author';
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(story)}&viewMode=story`,
    );
    await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.sb-errordisplay')).toBeHidden();

    const detail = page.getByRole('region', {
      name: 'フィードバック詳細',
      exact: true,
    });
    const edit = detail.getByRole('button', {
      name: 'このフィードバックを編集',
      exact: true,
    });
    const editDialog = page.getByRole('dialog', {
      name: 'フィードバックを編集',
      exact: true,
    });

    await test.step('元の投稿内容が入った編集フォームを開く', async () => {
      await expect(
        detail.getByRole('heading', {
          level: 1,
          name: authorFeedback.title,
          exact: true,
        }),
      ).toBeVisible();
      await edit.click();
      await expect(editDialog).toBeVisible();
      await expect(
        editDialog.getByRole('textbox', { name: 'タイトル必須', exact: true }),
      ).toHaveValue(authorFeedback.title);
      await expect(
        editDialog.getByRole('textbox', { name: '詳細必須', exact: true }),
      ).toHaveValue(authorFeedback.description);
    });

    await test.step('Escapeで編集ダイアログを閉じる', async () => {
      await page.keyboard.press('Escape');
      await expect(editDialog).toBeHidden();
    });

    await test.step('同じ投稿の編集を開き直し、フッターのキャンセルで閉じる', async () => {
      await edit.click();
      await expect(editDialog).toBeVisible();
      await editDialog
        .getByRole('textbox', { name: 'タイトル必須', exact: true })
        .fill('保存しない書きかけのタイトル');
      await editDialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(editDialog).toBeHidden();
    });

    await test.step('編集を開き直すと、書きかけではなく元の投稿内容が入っている', async () => {
      await edit.click();
      await expect(editDialog).toBeVisible();
      await expect(
        editDialog.getByRole('textbox', { name: 'タイトル必須', exact: true }),
      ).toHaveValue(authorFeedback.title);
      await page.keyboard.press('Escape');
      await expect(editDialog).toBeHidden();
    });

    const openDelete = detail.getByRole('button', {
      name: 'このフィードバックを削除',
      exact: true,
    });
    const deleteDialog = page.getByRole('alertdialog', {
      name: 'フィードバックを削除しますか？',
      exact: true,
    });
    const confirmation = deleteDialog.getByRole('textbox', {
      name: '確認のため「削除する」と入力してください',
      exact: true,
    });

    await test.step('削除確認の入力欄に途中まで入力する', async () => {
      await openDelete.click();
      await expect(deleteDialog).toBeVisible();
      await expect(confirmation).toHaveValue('');
      await confirmation.fill('削除');
      await expect(confirmation).toHaveValue('削除');
    });

    await test.step('キャンセルで削除確認を閉じる', async () => {
      await deleteDialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(deleteDialog).toBeHidden();
      await expect(
        page.getByText('フィードバックを削除しますか？', { exact: true }),
      ).toHaveCount(0);
    });

    await test.step('同じ投稿の削除確認を開き直すと入力が空になる', async () => {
      await openDelete.click();
      await expect(deleteDialog).toBeVisible();
      await expect(confirmation).toHaveValue('');
    });
  },
);
