import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const participants = page.getByRole('region', {
    name: '参加者',
    exact: true,
  });
  await expect(participants).toBeVisible({ timeout: 30_000 });
  return participants;
};

test(
  '主催者は参加者のカードのメニューから、メッセージを添えて参加者を外せる',
  {
    tag: [
      '@case:storybook-session-remove-participant',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const participants = await openStory(page, 'pages-sessions-詳細--default');
    const trigger = participants.getByRole('button', {
      name: 'プレイヤーAの操作',
      exact: true,
    });
    const dialog = page.getByRole('dialog', {
      name: 'プレイヤーAさんを参加者から外す',
      exact: true,
    });
    const message = dialog.getByRole('textbox', {
      name: 'プレイヤーAさんへのメッセージ',
      exact: true,
    });
    const open = async () => {
      await trigger.click();
      await page
        .getByRole('menuitem', { name: '参加者から外す', exact: true })
        .click();
      await expect(dialog).toBeVisible();
    };

    await test.step('メッセージの欄から始まり、Escで閉じるとメニューのボタンに戻る', async () => {
      await open();
      await expect(message).toBeFocused();
      await message.fill('連絡が取れなかったため');
      await expect(dialog).toContainText('11 / 200文字');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

    await test.step('開き直すと欄は空に戻っていて、「キャンセル」で閉じる', async () => {
      await open();
      await expect(message).toHaveValue('');
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText(/参加者から外しました$/)).toHaveCount(0);
    });

    await test.step('外すと、閉じて外したことを知らせ、見出しへフォーカスを移す', async () => {
      await open();
      await message.fill('連絡が取れなかったため');
      await dialog.getByRole('button', { name: '外す', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByText('プレイヤーAさんを参加者から外しました', {
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        participants.getByRole('heading', { name: '参加者', exact: true }),
      ).toBeFocused();
    });
  },
);

test(
  '主催者は準備中のセッションの操作のメニューから、募集を再開できる',
  {
    tag: [
      '@case:storybook-session-reopen-recruiting',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-詳細--reopen-recruiting-failed');
    const menu = page
      .getByRole('region', { name: '進行状況', exact: true })
      .getByRole('button', { name: 'セッションの操作', exact: true });
    const dialog = page.getByRole('alertdialog', {
      name: '募集を再開しますか？',
      exact: true,
    });
    const confirm = dialog.getByRole('button', {
      name: '再開する',
      exact: true,
    });
    const open = async () => {
      await menu.click();
      await page
        .getByRole('menuitem', { name: '募集を再開する', exact: true })
        .click();
      await expect(dialog).toBeVisible();
    };

    await test.step('再開の操作は進行状況の欄にだけあり、横の案内には出ない', async () => {
      await expect(
        page.getByRole('button', { name: 'セッションの操作', exact: true }),
      ).toHaveCount(1);
      await expect(
        page.getByRole('button', { name: '募集を再開する', exact: true }),
      ).toHaveCount(0);
    });

    await test.step('失敗のエラーは、Escで閉じて開き直すと消えている', async () => {
      await open();
      await confirm.click();
      await expect(dialog.getByRole('alert')).toHaveText(
        'フェーズの変更に失敗しました',
      );
      // エラーの表示より少しあとに送信中が終わる。送信中は Esc で閉じない
      await expect(confirm).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(menu).toBeFocused();
      await open();
      await expect(dialog.getByRole('alert')).toHaveCount(0);
    });

    await test.step('「キャンセル」で閉じても、再開の知らせは出ない', async () => {
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText('募集を再開しました')).toHaveCount(0);
    });

    await test.step('「再開する」で閉じ、再開したことを知らせる', async () => {
      await open();
      await confirm.click();
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByText('募集を再開しました', { exact: true }),
      ).toBeVisible();
    });
  },
);
