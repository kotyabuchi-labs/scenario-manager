import { expect, test } from '@playwright/test';

import { mockLinks } from '../../src/app/(main)/sessions/[id]/__mocks__/detailMocks';

test(
  '会場・ツールのリンク追加と削除確認をEscapeとキャンセルで閉じられる',
  {
    tag: [
      '@case:storybook-session-link-dialog-dismissal',
      '@variant:manager-link-dialogs-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const [original] = mockLinks;
    if (!original?.label) throw new Error('Storyに既存のリンクがありません');
    await page.setViewportSize({ width: 1920, height: 1080 });
    const story = 'pages-sessions-詳細--default';
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(story)}&viewMode=story`,
    );

    const tools = page.getByRole('region', {
      name: '会場・ツール',
      exact: true,
    });
    const existingLink = tools.getByRole('link', {
      name: original.label,
      exact: true,
    });
    await expect(existingLink).toHaveAttribute('href', original.url, {
      timeout: 30_000,
    });
    const originalLinkCount = await tools.getByRole('link').count();

    const openAdd = tools.getByRole('button', {
      name: 'リンクを追加',
      exact: true,
    });
    const addDialog = page.getByRole('dialog', {
      name: 'リンクを追加',
      exact: true,
    });
    const openDelete = tools.getByRole('button', {
      name: `${original.label}を削除`,
      exact: true,
    });
    const deleteDialog = page.getByRole('alertdialog', {
      name: `「${original.label}」を削除しますか？`,
      exact: true,
    });

    await test.step('リンク追加をEscapeで閉じる', async () => {
      await openAdd.click();
      await expect(addDialog).toBeVisible();
      await expect(addDialog).toHaveAttribute('data-scope', 'dialog');
      await page.keyboard.press('Escape');
      await expect(addDialog).toBeHidden();
    });

    await test.step('リンク追加を開き直してキャンセルで閉じる', async () => {
      await openAdd.click();
      await expect(addDialog).toBeVisible();
      await addDialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(addDialog).toBeHidden();
    });

    await test.step('既存リンクの削除確認をEscapeで閉じる', async () => {
      await openDelete.click();
      await expect(deleteDialog).toBeVisible();
      await expect(deleteDialog).toHaveAttribute('data-scope', 'dialog');
      await page.keyboard.press('Escape');
      await expect(deleteDialog).toBeHidden();
    });

    await test.step('削除確認を開き直してキャンセルし、リンクが残る', async () => {
      await openDelete.click();
      await expect(deleteDialog).toBeVisible();
      await deleteDialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(deleteDialog).toBeHidden();
      await expect(existingLink).toHaveAttribute('href', original.url);
      await expect(tools.getByRole('link')).toHaveCount(originalLinkCount);
    });
  },
);
