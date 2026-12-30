import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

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
        'セッションの状態を変更できませんでした',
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

test(
  '主催者は利用者を探して選び、参加の枠を決めて参加者に追加できる',
  {
    tag: [
      '@case:storybook-session-add-participant',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const participants = await openStory(page, 'pages-sessions-詳細--default');
    const trigger = participants.getByRole('button', {
      name: '参加者を追加',
      exact: true,
    });
    const dialog = page.getByRole('dialog', {
      name: '参加者を追加',
      exact: true,
    });
    const search = dialog.getByRole('textbox', {
      name: '利用者を探す',
      exact: true,
    });
    const candidate = dialog.getByRole('radio', { name: /雨宮/ });
    const submit = dialog.getByRole('button', {
      name: '参加を確定',
      exact: true,
    });
    const open = async () => {
      await trigger.click();
      await expect(dialog).toBeVisible();
    };

    await test.step('検索欄から始まり、Escで閉じると開いたボタンに戻る', async () => {
      await open();
      await expect(search).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

    await test.step('選ばずに送ると、選ぶよう伝える', async () => {
      await open();
      await submit.click();
      await expect(
        dialog.getByText('追加する利用者を選んでください', { exact: true }),
      ).toBeVisible();
    });

    await test.step('検索欄の外枠の左端（虫眼鏡の位置）を押しても入力できる', async () => {
      await search.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(search).toBeFocused();
    });

    await test.step('候補はキーボードでも選べ、入力を変えると選択が外れる', async () => {
      await search.fill('ama');
      await expect(candidate).toBeVisible();
      await search.press('Tab');
      await expect(candidate).toBeFocused();
      await page.keyboard.press('Space');
      await expect(candidate).toBeChecked();
      await search.fill('amam');
      await expect(candidate).not.toBeChecked();
    });

    await test.step('「キャンセル」で閉じて開き直すと、入力は空に戻っている', async () => {
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await open();
      await expect(search).toHaveValue('');
      await expect(dialog.getByRole('radio', { name: /雨宮/ })).toHaveCount(0);
    });

    await test.step('枠を選んで追加すると、閉じて追加したことを知らせる', async () => {
      await search.fill('ama');
      await dialog.getByText('雨宮', { exact: true }).click();
      await dialog.getByText('観戦者', { exact: true }).click();
      await expect(
        dialog.getByRole('radio', { name: '観戦者', exact: true }),
      ).toBeChecked();
      await submit.click();
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByText('雨宮さんを参加者に追加しました', { exact: true }),
      ).toBeVisible();
      await expect(trigger).toBeFocused();
    });
  },
);

test(
  '満席のとき、参加者の追加と募集の再開の確認から、参加上限の編集へ移れる',
  {
    tag: [
      '@case:storybook-session-seats-full',
      '@variant:seats-full-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const participants = await openStory(
      page,
      'pages-sessions-詳細--preparation-seats-full',
    );
    const basicInfo = page.getByRole('region', {
      name: '基本情報',
      exact: true,
    });
    const capacity = basicInfo.getByRole('spinbutton', {
      name: '参加上限の人数',
      exact: true,
    });
    const editCapacity = async (dialog: Locator) => {
      await expect(dialog.getByText(/^満席 \d+ \/ \d+$/)).toBeVisible();
      await dialog
        .getByRole('button', { name: '参加上限を変更', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(capacity).toBeFocused();
      await basicInfo
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(capacity).toHaveCount(0);
    };

    await test.step('横の案内には、参加上限を変える操作を出さない', async () => {
      await expect(
        page.getByRole('button', { name: '参加上限を変更', exact: true }),
      ).toHaveCount(0);
    });

    await test.step('参加者を追加', async () => {
      await participants
        .getByRole('button', { name: '参加者を追加', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: '参加者を追加',
        exact: true,
      });
      await expect(
        dialog.getByRole('radio', { name: 'プレイヤー', exact: true }),
      ).toBeDisabled();
      await editCapacity(dialog);
    });

    await test.step('募集の再開', async () => {
      await page
        .getByRole('region', { name: '進行状況', exact: true })
        .getByRole('button', { name: 'セッションの操作', exact: true })
        .click();
      await page
        .getByRole('menuitem', { name: '募集を再開する', exact: true })
        .click();
      await editCapacity(
        page.getByRole('alertdialog', {
          name: '募集を再開しますか？',
          exact: true,
        }),
      );
    });
  },
);

test(
  '利用者の検索に失敗したら、「再試行」で候補を出せる',
  {
    tag: [
      '@case:storybook-session-add-participant-search-failed',
      '@variant:search-failed-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const participants = await openStory(
      page,
      'pages-sessions-詳細--member-search-failed',
    );
    await participants
      .getByRole('button', { name: '参加者を追加', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: '参加者を追加',
      exact: true,
    });
    const search = dialog.getByRole('textbox', {
      name: '利用者を探す',
      exact: true,
    });
    await search.fill('ama');
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('利用者を検索できませんでした');
    await alert.getByRole('button', { name: '再試行', exact: true }).click();
    await expect(dialog.getByRole('radio', { name: /雨宮/ })).toBeVisible();
    await expect(alert).toHaveCount(0);
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('ama');
  },
);
