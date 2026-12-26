import { expect, test } from '@playwright/test';

test(
  '主催者はセッションの操作のメニューから、遊んだ日を選んで日程の再調整を始められる',
  {
    tag: [
      '@case:storybook-session-reschedule',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(
      `/iframe.html?id=${encodeURIComponent('pages-sessions-詳細--reschedule-failed')}&viewMode=story`,
    );
    const menu = page
      .getByRole('region', { name: '進行状況', exact: true })
      .getByRole('button', { name: 'セッションの操作', exact: true });
    const dialog = page.getByRole('dialog', {
      name: '日程の再調整',
      exact: true,
    });
    const played = dialog
      .getByRole('group', { name: '実際に遊んだ日', exact: true })
      .getByRole('checkbox');
    const message = dialog.getByRole('textbox', {
      name: '参加者へのメッセージ',
      exact: true,
    });
    const submit = dialog.getByRole('button', {
      name: '再調整を始める',
      exact: true,
    });
    const open = async () => {
      await menu.click();
      await page
        .getByRole('menuitem', { name: '日程を再調整する', exact: true })
        .click();
      await expect(dialog).toBeVisible();
    };
    await expect(menu).toBeVisible({ timeout: 30_000 });

    await test.step('再調整の操作は進行状況の欄にだけあり、横の案内には出ない', async () => {
      await expect(
        page.getByRole('button', { name: 'セッションの操作', exact: true }),
      ).toHaveCount(1);
      await expect(
        page.getByRole('button', { name: '日程を再調整する', exact: true }),
      ).toHaveCount(0);
    });

    await test.step('遊んだ日はどれも選ばれておらず、キーボードで選んで外せる', async () => {
      await open();
      await expect(played).toHaveCount(2);
      await expect(played.first()).not.toBeChecked();
      await expect(played.last()).not.toBeChecked();
      await played.first().focus();
      await page.keyboard.press('Space');
      await expect(played.first()).toBeChecked();
      await expect(played.last()).not.toBeChecked();
      await page.keyboard.press('Space');
      await expect(played.first()).not.toBeChecked();
    });

    await test.step('失敗のエラーと入力は、Escで閉じて開き直すと消えている', async () => {
      await played.first().focus();
      await page.keyboard.press('Space');
      await message.fill('人数が揃わなかったため');
      await submit.click();
      await expect(dialog.getByRole('alert')).toHaveText(
        '日程の再調整を始められませんでした',
      );
      await expect(played.first()).toBeChecked();
      await expect(message).toHaveValue('人数が揃わなかったため');
      // エラーの表示より少しあとに送信中が終わる。送信中は Esc で閉じない
      await expect(submit).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(menu).toBeFocused();
      await open();
      await expect(dialog.getByRole('alert')).toHaveCount(0);
      await expect(played.first()).not.toBeChecked();
      await expect(message).toHaveValue('');
    });

    await test.step('「キャンセル」で閉じても、再調整の知らせは出ない', async () => {
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText('日程の再調整を始めました')).toHaveCount(0);
    });

    await test.step('「再調整を始める」で閉じ、始めたことを知らせる', async () => {
      await open();
      await submit.click();
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByText('日程の再調整を始めました', { exact: true }),
      ).toBeVisible();
    });
  },
);
