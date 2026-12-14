import { expect, test } from '@playwright/test';

import { FeedbackDetailPage } from '../pages/feedback-detail-page';
import { FeedbackPage } from '../pages/feedback-page';

test(
  '削除確認は合言葉で有効になり、Escapeとキャンセルの後も投稿を表示できる',
  {
    tag: [
      '@case:feedback-detail-delete-dismissal',
      '@variant:author',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const list = new FeedbackPage(page);
    await list.goto();
    const card = list.getCardLinkForLegacySeed();
    await expect(card).toBeVisible();
    const title = (await card.innerText()).trim();
    await card.click();

    const detail = new FeedbackDetailPage(page);
    await expect(detail.heading).toHaveText(title);
    const detailUrl = page.url();
    const openDelete = page.getByRole('button', {
      name: 'このフィードバックを削除',
      exact: true,
    });
    const dialogTitle = 'フィードバックを削除しますか？';
    const dialog = page.getByRole('alertdialog', {
      name: dialogTitle,
      exact: true,
    });
    const confirmText = '削除する';
    const confirmation = dialog.getByRole('textbox', {
      name: `確認のため「${confirmText}」と入力してください`,
      exact: true,
    });
    const confirm = dialog.getByRole('button', {
      name: confirmText,
      exact: true,
    });

    await test.step('合言葉で確認ボタンを有効にしてもEscapeで閉じられる', async () => {
      await openDelete.click();
      await expect(dialog).toBeVisible();
      await expect(confirm).toBeVisible();
      await expect(confirm).toBeDisabled();
      await confirmation.fill('削除');
      await expect(confirm).toBeDisabled();
      await confirmation.fill(confirmText);
      await expect(confirm).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect(page.getByText(dialogTitle, { exact: true })).toHaveCount(0);
      await expect(page).toHaveURL(detailUrl);
    });

    await test.step('入力を初期化して再表示し、キャンセル後も同じ投稿を読み込める', async () => {
      await openDelete.click();
      await expect(dialog).toBeVisible();
      await expect(confirmation).toHaveValue('');
      await expect(confirm).toBeDisabled();
      await confirmation.fill(confirmText);
      await expect(confirm).toBeEnabled();
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(page.getByText(dialogTitle, { exact: true })).toHaveCount(0);
      await expect(page).toHaveURL(detailUrl);
      await page.reload();
      await expect(page).toHaveURL(detailUrl);
      await expect(detail.heading).toHaveText(title);
    });
  },
);
