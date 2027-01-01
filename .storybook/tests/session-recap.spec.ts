import { expect, test } from '@playwright/test';

import { finishMockActions, pauseMockActions } from './pauseMockActions';

const SAVED_RESULT = '全員生還';

test(
  '過去のセッションの詳細で、主催者は結果と振り返りを直せる',
  {
    tag: [
      '@case:storybook-session-recap-edit',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(
      `/iframe.html?id=${encodeURIComponent('pages-sessions-履歴の詳細--recap-manager')}&viewMode=story`,
    );
    const recap = page.getByRole('region', { name: '振り返り', exact: true });
    await expect(recap).toBeVisible({ timeout: 30_000 });
    const edit = recap.getByRole('button', { name: '振り返りを編集' });
    const result = recap.getByRole('textbox', { name: '結果', exact: true });
    const body = recap.getByRole('textbox', { name: '振り返り', exact: true });
    const savedResult = recap.getByText(SAVED_RESULT, { exact: true });

    // 「キャンセル」でやめると、書きかけを捨てて元の表示に戻る
    await expect(savedResult).toBeVisible();
    await edit.click();
    await expect(result).toBeFocused();
    await expect(result).toHaveValue(SAVED_RESULT);
    await result.fill('書きかけ');
    await recap.getByRole('button', { name: 'キャンセル' }).click();
    await expect(edit).toBeFocused();
    await expect(result).toHaveCount(0);
    await expect(savedResult).toBeVisible();

    // 保存の応答を待つ間に、直した内容の表示に変わる
    await edit.click();
    await result.fill('1名ロスト');
    // 結果の欄の Enter では送信せず、振り返りの欄へ移る
    await result.press('Enter');
    await expect(body).toBeFocused();
    await body.fill('灯台守は終点に残りました。\n次は続編で。');
    await expect(recap.getByText('5 / 30', { exact: true })).toBeVisible();
    await pauseMockActions(page);
    await recap.getByRole('button', { name: '保存する' }).click();
    await expect(recap.getByText('1名ロスト', { exact: true })).toBeVisible();
    const savedBody = recap.getByText('灯台守は終点に残りました。');
    await expect(savedBody).toBeVisible();
    await expect(savedBody).toHaveCSS('white-space', 'pre-wrap');
    await expect(edit).toHaveCount(0);
    await finishMockActions(page);
    await expect(edit).toBeFocused();
  },
);
