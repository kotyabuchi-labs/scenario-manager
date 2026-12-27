import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const BELL_STORY = 'blocks-notificationbell';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

// ベルのパネルは PC だけ。スマホはベルから通知の画面へ移る
test(
  'ヘッダーの通知のパネルを1920pxで確かめる',
  {
    tag: [
      '@case:storybook-notification-bell-panel',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });

    await test.step('押すと新しい順に5件の通知を並べたパネルが開く', async () => {
      await openStory(page, `${BELL_STORY}--unread`);
      await page.getByRole('button', { name: '通知（未読 3件）' }).click();
      const panel = page.getByRole('dialog', { name: '最近の通知' });
      await expect(panel).toBeVisible();
      await expect(panel.getByText('未読 3件', { exact: true })).toBeVisible();
      const rows = panel.getByRole('listitem');
      await expect(rows).toHaveCount(5);
      await expect(rows.first()).toContainText(
        'ゆずさんが「夜明けのない図書館」に参加を申請しました',
      );
      await expect(rows.last()).toContainText(
        '「廃線ラストトレイン卓」の日程が決まりました',
      );
    });

    await test.step('「すべての通知を見る」は通知の画面へ移るリンク', async () => {
      const panel = page.getByRole('dialog', { name: '最近の通知' });
      await expect(
        panel.getByRole('link', { name: 'すべての通知を見る' }),
      ).toHaveAttribute('href', '/notifications');
    });

    await test.step('Escape でパネルが閉じ、フォーカスが通知のボタンに戻る', async () => {
      await page.keyboard.press('Escape');
      await expect(
        page.getByRole('dialog', { name: '最近の通知' }),
      ).toBeHidden();
      await expect(
        page.getByRole('button', { name: '通知（未読 3件）' }),
      ).toBeFocused();
    });

    await test.step('「すべて既読にする」で未読の表示とバッジが消える', async () => {
      await page.getByRole('button', { name: '通知（未読 3件）' }).click();
      const panel = page.getByRole('dialog', { name: '最近の通知' });
      await panel.getByRole('button', { name: 'すべて既読にする' }).click();
      await expect(panel.getByText('未読 0件', { exact: true })).toBeVisible();
      await expect(
        panel.getByRole('listitem').filter({ hasText: /未読$/ }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: '通知', exact: true }),
      ).toBeVisible();
    });

    await test.step('既読にできないと未読とバッジを戻して知らせる', async () => {
      await openStory(page, `${BELL_STORY}--mark-all-read-failed`);
      await page.getByRole('button', { name: '通知（未読 3件）' }).click();
      const panel = page.getByRole('dialog', { name: '最近の通知' });
      await panel.getByRole('button', { name: 'すべて既読にする' }).click();
      await expect(
        page.getByText('通知を既読にできませんでした'),
      ).toBeVisible();
      await expect(panel.getByText('未読 3件', { exact: true })).toBeVisible();
      await expect(
        panel.getByRole('listitem').filter({ hasText: /未読$/ }),
      ).toHaveCount(3);
      await expect(
        page.getByRole('button', { name: '通知（未読 3件）' }),
      ).toBeVisible();
    });

    await test.step('最初の取得に失敗すると、件数や一覧の代わりに確認できなかったことを出す', async () => {
      await openStory(page, `${BELL_STORY}--initial-load-failed`);
      await page
        .getByRole('button', { name: '通知（確認できませんでした）' })
        .click();
      const panel = page.getByRole('dialog', { name: '最近の通知' });
      await expect(
        panel.getByText('通知を確認できませんでした', { exact: true }),
      ).toBeVisible();
      await expect(panel.getByRole('button')).toHaveText(['再試行']);
      await expect(panel.getByRole('listitem')).toHaveCount(0);
    });

    await test.step('取り直しに失敗すると、前の件数と一覧を残して知らせる', async () => {
      await openStory(page, `${BELL_STORY}--refresh-failed`);
      await page
        .getByRole('button', {
          name: '通知（未読 3件、最新の通知を確認できませんでした）',
        })
        .click();
      const panel = page.getByRole('dialog', { name: '最近の通知' });
      await expect(
        panel.getByText('最新の通知を確認できませんでした', { exact: true }),
      ).toBeVisible();
      await expect(panel.getByRole('button', { name: '再試行' })).toBeVisible();
      await expect(panel.getByText('未読 3件', { exact: true })).toBeVisible();
      await expect(panel.getByRole('listitem')).toHaveCount(5);
    });
  },
);

test(
  'スマホの幅ではベルから通知の画面へ移る（390px）',
  {
    tag: [
      '@case:storybook-notification-bell-mobile',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openStory(page, 'blocks-notificationbelllink--unread');
    const bell = page.getByRole('link', { name: '通知（未読 3件）' });
    await expect(bell).toHaveAttribute('href', '/notifications');
    await expect(bell.getByText('3', { exact: true })).toBeVisible();
    await bell.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await openStory(page, 'blocks-notificationbelllink--initial-load-failed');
    await expect(
      page
        .getByRole('link', { name: '通知（確認できませんでした）' })
        .locator('[data-part="failure"]'),
    ).toBeVisible();
    await openStory(page, 'blocks-notificationbelllink--refresh-failed');
    const staleBell = page.getByRole('link', {
      name: '通知（未読 3件、最新の通知を確認できませんでした）',
    });
    await expect(staleBell.getByText('3', { exact: true })).toBeVisible();
    await expect(staleBell.locator('[data-part="failure"]')).toBeVisible();
  },
);
