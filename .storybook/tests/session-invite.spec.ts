import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  const trigger = page.getByRole('button', { name: '招待を送る', exact: true });
  await expect(trigger).toBeVisible({ timeout: 30_000 });
  const dialog = page.getByRole('dialog', { name: '招待を送る', exact: true });
  return {
    trigger,
    dialog,
    search: dialog.getByRole('textbox', { name: '利用者を探す', exact: true }),
    open: async () => {
      await trigger.click();
      await expect(dialog).toBeVisible();
    },
  };
};

test(
  '主催者は「招待を送る」から、フォロー中の人や探した人を選んで招待できる',
  {
    tag: [
      '@case:storybook-session-invite',
      '@variant:link-only-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const { trigger, dialog, search, open } = await openStory(
      page,
      'pages-sessions-詳細--link-only',
    );
    const following = dialog.getByRole('group', {
      name: 'フォロー中',
      exact: true,
    });
    const selected = dialog.getByRole('group', { name: '選択中', exact: true });
    const amamiya = dialog.getByRole('checkbox', { name: /雨宮/ });
    const ren = dialog.getByRole('checkbox', { name: /れん/ });

    await test.step('検索欄から始まり、フォロー中の人が並び、Escで閉じると開いたボタンに戻る', async () => {
      await open();
      await expect(search).toBeFocused();
      await expect(following.getByRole('checkbox')).toHaveCount(3);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

    await test.step('選ばずに送ると、選ぶよう伝える', async () => {
      await open();
      await dialog.getByRole('button', { name: '送る', exact: true }).click();
      await expect(
        dialog.getByText('招待する利用者を選んでください', { exact: true }),
      ).toBeVisible();
    });

    await test.step('検索欄の外枠の左端（虫眼鏡の位置）を押しても入力できる', async () => {
      await search.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(search).toBeFocused();
    });

    await test.step('候補はクリックでもキーボードでも選べ、もう一度押すと外れる', async () => {
      await following.getByText('雨宮', { exact: true }).click();
      await expect(amamiya).toBeChecked();
      await ren.focus();
      await page.keyboard.press('Space');
      await expect(
        dialog.getByRole('button', { name: '2人に送る', exact: true }),
      ).toBeVisible();
      await page.keyboard.press('Space');
      await expect(ren).not.toBeChecked();
    });

    await test.step('別の名前で探しても、選んだ人は「選択中」に残り、そこから外せる', async () => {
      await search.fill('ren');
      // 探すつもりの Enter で、選んだ人に送ってしまわない
      await search.press('Enter');
      await expect(
        dialog.getByRole('group', { name: '検索結果', exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByRole('button', { name: '1人に送る', exact: true }),
      ).toBeEnabled();
      await selected.getByText('雨宮', { exact: true }).click();
      await expect(selected).toHaveCount(0);
      await expect(search).toBeFocused();
      await expect(
        dialog.getByRole('button', { name: '送る', exact: true }),
      ).toBeVisible();
    });

    await test.step('「キャンセル」で閉じて開き直すと、選択と検索は空に戻っている', async () => {
      await dialog.getByText('れん', { exact: true }).click();
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await open();
      await expect(search).toHaveValue('');
      await expect(ren).not.toBeChecked();
    });

    await test.step('2人を選んで送ると、閉じて人数を知らせる', async () => {
      await following.getByText('雨宮', { exact: true }).click();
      await following.getByText('れん', { exact: true }).click();
      await dialog
        .getByRole('button', { name: '2人に送る', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByText('2人に招待を送りました', { exact: true }),
      ).toBeVisible();
      await expect(trigger).toBeFocused();
    });
  },
);

test(
  '招待の候補を読み込めないとき、「再試行」で読み込み直せる',
  {
    tag: [
      '@case:storybook-session-invite-load-failed',
      '@variant:invite-load-failed-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const { dialog, search, open } = await openStory(
      page,
      'pages-sessions-詳細--invite-candidates-failed',
    );
    await open();
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('フォロー中の人を読み込めませんでした');
    await alert.getByRole('button', { name: '再試行', exact: true }).click();
    await expect(
      dialog.getByRole('group', { name: 'フォロー中', exact: true }),
    ).toBeVisible();
    await expect(alert).toHaveCount(0);
    await expect(search).toBeFocused();
  },
);

test(
  '招待する人の検索に失敗したとき、「再試行」で同じ名前で探し直せる',
  {
    tag: [
      '@case:storybook-session-invite-search-failed',
      '@variant:invite-search-failed-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const { dialog, search, open } = await openStory(
      page,
      'pages-sessions-詳細--invite-search-failed',
    );
    await open();
    await search.fill('ama');
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('利用者を検索できませんでした');
    await alert.getByRole('button', { name: '再試行', exact: true }).click();
    await expect(
      dialog
        .getByRole('group', { name: '検索結果', exact: true })
        .getByRole('checkbox', { name: /雨宮/ }),
    ).toBeVisible();
    await expect(alert).toHaveCount(0);
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('ama');
  },
);
