import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const openStory = async (page: Page, id: string, size = desktop) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
};

const unsaved = (page: Page) => page.getByText('未保存の変更があります');

/** 変更を残したまま「キャンセル」で離れようとして、取りやめ、もう一度で変更を捨てて移る。selected は、選んだままであるべき項目。 */
const leaveWithChanges = async (page: Page, selected: Locator) => {
  const tracker = page.getByTestId('move-tracker');
  const dialog = page.getByRole('alertdialog', {
    name: '保存していない変更があります',
    exact: true,
  });
  const leave = page.getByRole('link', { name: 'キャンセル', exact: true });

  await test.step('確認はEscと「キャンセル」で閉じ、変更は残る', async () => {
    await leave.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await leave.click();
    await dialog
      .getByRole('button', { name: 'キャンセル', exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await expect(tracker).toHaveAttribute('data-moved-to', '');
  });

  await test.step('メニューからの移動とログアウトでも確認が出て、取りやめるとメニューのボタンに戻る', async () => {
    for (const [menu, item] of [
      [
        page.getByRole('button', { name: 'メニューを開く', exact: true }),
        page.getByRole('button', { name: 'シナリオ検索', exact: true }),
      ],
      [
        page.getByRole('button', { name: /^ユーザーメニュー/ }),
        page.getByRole('menuitem', { name: 'ログアウト', exact: true }),
      ],
      [
        page.getByRole('button', { name: /^ユーザーメニュー/ }),
        page.getByRole('menuitem', { name: 'プロフィール設定', exact: true }),
      ],
    ] as const) {
      await menu.click();
      await item.click();
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole('button', { name: 'キャンセル', exact: true }),
      ).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(menu).toBeFocused();
      await expect(tracker).toHaveAttribute('data-moved-to', '');
    }
  });

  await test.step('「変更を捨てて移動」を押すと、元の行き先へ移る', async () => {
    await leave.click();
    await dialog
      .getByRole('button', { name: '変更を捨てて移動', exact: true })
      .click();
    await expect(tracker).toHaveAttribute(
      'data-moved-to',
      /^\/sessions\/[0-9A-Z]{26}$/,
    );
    await expect(dialog).toHaveCount(0);
  });
};

test(
  'スケジュールの提出で、他の人の時間帯を足して外し、保存せずに離れる前に確認が出る',
  {
    tag: [
      '@case:storybook-schedule-submit-leave',
      '@variant:submit-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-スケジュールの提出--leaving');
    const others = page.getByRole('complementary', {
      name: '他の人のスケジュール',
      exact: true,
    });
    const slot = others
      .getByRole('group', { name: 'PL 田中' })
      .getByRole('button', { name: /18:00.*22:00/ });
    const removeButtons = page.getByRole('button', { name: /を削除$/ });

    await test.step('他の人の時間帯を押すと、自分の一覧に加わる', async () => {
      await expect(removeButtons).toHaveCount(1);
      await slot.click();
      await expect(slot).toHaveAttribute('aria-pressed', 'true');
      await expect(removeButtons).toHaveCount(2);
      await expect(unsaved(page)).toBeVisible();
    });

    await test.step('一覧から削除すると、選択も外れる', async () => {
      await page.getByRole('button', { name: /18:00.*22:00.*を削除$/ }).click();
      await expect(removeButtons).toHaveCount(1);
      await expect(slot).toHaveAttribute('aria-pressed', 'false');
      await slot.click();
      await expect(unsaved(page)).toBeVisible();
    });

    await leaveWithChanges(page, slot);
  },
);

test(
  'スマホのスケジュールの提出で、閉じているドロワーを開き、他の人の時間帯を足す',
  {
    tag: [
      '@case:storybook-schedule-submit-drawer',
      '@variant:submit-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-スケジュールの提出--mobile', mobile);
    const drawer = page.getByRole('dialog', {
      name: '他の人のスケジュール',
      exact: true,
    });
    const slot = page
      .getByRole('group', { name: 'PL 田中' })
      .getByRole('button', { name: /18:00.*22:00/ });

    await expect(
      page.getByRole('button', { name: '提出を保存', exact: true }),
    ).toBeVisible();
    await expect(drawer).toBeHidden();
    await expect(slot).toBeHidden();

    await page
      .getByRole('button', { name: '他の人のスケジュール', exact: true })
      .click();
    await expect(drawer).toBeVisible();
    await drawer.locator(slot).click();
    await expect(drawer.locator(slot)).toHaveAttribute('aria-pressed', 'true');
    await drawer.getByRole('button', { name: '閉じる', exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(unsaved(page)).toBeVisible();
  },
);

test(
  '日程の確定で、おすすめ候補を選び、保存せずに離れる前に確認が出る',
  {
    tag: [
      '@case:storybook-schedule-confirm-leave',
      '@variant:confirm-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-日程の確定--leaving');
    const candidate = page
      .getByRole('region', { name: 'おすすめ候補', exact: true })
      .getByRole('button', { name: /全ユーザー参加可/ });

    await test.step('おすすめ候補を押すと、選択中の日程に加わる', async () => {
      await expect(candidate).toHaveAttribute('aria-pressed', 'false');
      await candidate.click();
      await expect(candidate).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page
          .getByRole('region', { name: '選択中の日程', exact: true })
          .getByRole('listitem'),
      ).toHaveText([/12\/7 .*19:00〜22:00/]);
    });

    await test.step('選択中の日程から削除すると、候補の選択も外れる', async () => {
      await page.getByRole('button', { name: /19:00から22:00を削除$/ }).click();
      await expect(candidate).toHaveAttribute('aria-pressed', 'false');
      await candidate.click();
    });

    await leaveWithChanges(page, candidate);
  },
);

test(
  'スマホの日程の確定で、件数の付いたボタンからおすすめ候補を開き、選んで外す',
  {
    tag: [
      '@case:storybook-schedule-confirm-drawer',
      '@variant:confirm-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-日程の確定--mobile', mobile);
    const drawer = page.getByRole('dialog', {
      name: '候補と選択中の日程',
      exact: true,
    });
    const candidate = drawer
      .getByRole('region', { name: 'おすすめ候補', exact: true })
      .getByRole('button', { name: /全ユーザー参加可/ });

    await expect(drawer).toBeHidden();
    await page
      .getByRole('button', { name: 'おすすめ (2)', exact: true })
      .click();
    await expect(drawer).toBeVisible();
    await candidate.click();
    await expect(candidate).toHaveAttribute('aria-pressed', 'true');
    await drawer.getByRole('button', { name: /19:00から22:00を削除$/ }).click();
    await expect(candidate).toHaveAttribute('aria-pressed', 'false');
  },
);

test(
  '日程調整の画面で権限を確認できなかったときは、再試行でページを読み直す',
  {
    tag: [
      '@case:storybook-schedule-permission-retry',
      '@variant:retry-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(
      page,
      'pages-sessions-共通-components-permissioncheckerror--retry',
    );
    const region = page.getByRole('region', {
      name: '権限の確認',
      exact: true,
    });
    await expect(region).toHaveAttribute('data-refresh-count', '0');
    await region.getByRole('button', { name: '再試行', exact: true }).click();
    await expect(region).toHaveAttribute('data-refresh-count', '1');
  },
);

// CIの変更影響分析と部分選択を実測するための実験用コメント。
