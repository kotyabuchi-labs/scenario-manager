import { expect, test } from '@playwright/test';

import { mockSession } from '../../src/app/(main)/sessions/[id]/__mocks__/detailMocks';

test(
  'GMメモの下書きをキャンセルし、編集を開き直すと元のメモを表示する',
  {
    tag: [
      '@case:storybook-session-gm-memo-cancel',
      '@variant:manager-edit-cancel-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const original = mockSession.sessionMemo;
    if (!original) throw new Error('Storyに元のGMメモがありません');
    await page.setViewportSize({ width: 1920, height: 1080 });
    const story = 'pages-sessions-詳細--default';
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(story)}&viewMode=story`,
    );

    const detail = page.getByRole('region', {
      name: 'セッション詳細',
      exact: true,
    });
    const memo = detail.getByRole('region', { name: 'GMメモ', exact: true });
    const edit = memo.getByRole('button', {
      name: 'GMメモを編集',
      exact: true,
    });
    const displayedMemo = memo.getByText(original, { exact: true });
    const input = memo.getByRole('textbox');

    await test.step('元のメモが入ったフォームで下書きと文字数を確かめる', async () => {
      await expect(displayedMemo).toBeVisible({ timeout: 30_000 });
      await edit.click();
      await expect(input).toHaveValue(original);
      const draft = '次回のための下書き';
      await input.fill(draft);
      await expect(input).toHaveValue(draft);
      await expect(
        memo.getByText(`${draft.length} / 2000`, { exact: true }),
      ).toBeVisible();
    });

    await test.step('通常のキー入力で上限を超えると検証エラーを表示する', async () => {
      await input.fill('あ'.repeat(2000));
      await input.press('End');
      await input.press('x');
      await expect(
        memo.getByText('2001 / 2000', { exact: true }),
      ).toBeVisible();
      await memo.getByRole('button', { name: '保存', exact: true }).click();
      await expect(memo.getByRole('alert')).toHaveText(
        'メモは2000文字以内で入力してください',
      );
    });

    await test.step('キャンセルで元のメモの表示に戻る', async () => {
      await memo
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(input).toBeHidden();
      await expect(displayedMemo).toBeVisible();
    });

    await test.step('同じメモを編集し直すと下書きが残っていない', async () => {
      await edit.click();
      await expect(input).toHaveValue(original);
      await expect(memo.getByRole('alert')).toHaveCount(0);
    });
  },
);
