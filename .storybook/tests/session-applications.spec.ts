import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
};

/** 表示している申請の名前を、並んでいる順に返す。 */
const visibleCardNames = (page: Page) =>
  page
    .getByRole('article', { name: /さんの申請$/ })
    .filter({ visible: true })
    .evaluateAll((cards) =>
      cards.map((card) => card.getAttribute('aria-label')),
    );

test(
  '主催者は申請者のページへ進み、並び替え、承認・拒否を確定できる',
  {
    tag: [
      '@case:storybook-session-applications-review',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-参加申請管理--default');
    const akane = page.getByRole('article', { name: 'あかねさんの申請' });
    const notice = page.getByRole('status');

    await test.step('申請者の名前は、その人のプロフィールへつながる', async () => {
      await expect(
        akane.getByRole('link', { name: 'あかね', exact: true }),
      ).toHaveAttribute('href', '/users/01HUSER0000000000000000002');
    });

    await test.step('並び替えを選ぶと、申請の順番が変わる', async () => {
      await expect
        .poll(() => visibleCardNames(page))
        .toEqual([
          'こはくさんの申請',
          'あかねさんの申請',
          'ゆずきさんの申請',
          'れんさんの申請',
        ]);
      await page
        .getByRole('radiogroup', { name: '並び替え' })
        .getByRole('radio', { name: '古い順', exact: true })
        .click();
      await expect
        .poll(() => visibleCardNames(page))
        .toEqual([
          'れんさんの申請',
          'ゆずきさんの申請',
          'あかねさんの申請',
          'こはくさんの申請',
        ]);
    });

    await test.step('名前に合う申請が無いときの「検索をクリア」で、一覧が戻る', async () => {
      const search = page.getByRole('searchbox', { name: '申請者名で検索' });
      await search.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(search).toBeFocused();
      await search.fill('いない人');
      await expect.poll(() => visibleCardNames(page)).toEqual([]);
      await page
        .getByRole('button', { name: '検索をクリア', exact: true })
        .click();
      await expect(search).toHaveValue('');
      await expect.poll(() => visibleCardNames(page)).toHaveLength(4);
    });

    await test.step('左の列で状態を選ぶと、その状態に絞り込まれる', async () => {
      const filter = page.getByRole('radiogroup', { name: '状態' });
      await filter.locator('label').filter({ hasText: 'すべて' }).click();
      await expect(filter.getByRole('radio', { name: /すべて/ })).toBeChecked();
      await filter.locator('label').filter({ hasText: '承認待ち' }).click();
      await expect(
        filter.getByRole('radio', { name: /承認待ち/ }),
      ).toBeChecked();
    });

    const rejectButton = akane.getByRole('button', {
      name: 'あかねの申請を拒否する',
      exact: true,
    });
    const dialog = page.getByRole('alertdialog', {
      name: 'あかねさんの申請を拒否しますか？',
      exact: true,
    });

    await test.step('拒否の確認は、Escと「キャンセル」で閉じ、申請は残る', async () => {
      await rejectButton.click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await rejectButton.click();
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(akane).toBeVisible();
      await expect(page.getByText(/申請を拒否しました$/)).toHaveCount(0);
    });

    await test.step('拒否を確定すると、確認が閉じて拒否したことを知らせる', async () => {
      await rejectButton.click();
      await dialog
        .getByRole('button', { name: '拒否する', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(notice).toHaveText('あかねさんの申請を拒否しました');
    });

    await test.step('承認すると、承認したことを知らせる', async () => {
      await page
        .getByRole('button', { name: 'ゆずきの申請を承認する', exact: true })
        .click();
      await expect(notice).toHaveText('ゆずきさんの申請を承認しました');
    });
  },
);

test(
  'GM の枠の申請は、GM が入れ替わることを確かめてから承認する',
  {
    tag: [
      '@case:storybook-session-keeper-replace',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-参加申請管理--keeper-replace');
    const card = page.getByRole('article', { name: 'つばささんの申請' });
    const approveButton = card.getByRole('button', {
      name: 'つばさの申請を承認する',
      exact: true,
    });
    const dialog = page.getByRole('alertdialog', {
      name: 'GMが入れ替わります',
      exact: true,
    });

    await test.step('確認は、Escと「キャンセル」で閉じ、申請は残る', async () => {
      await approveButton.click();
      await expect(dialog).toContainText('はるかさんは参加から外れ');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await approveButton.click();
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole('button', { name: 'キャンセル', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(approveButton).toBeVisible();
      await expect(page.getByText(/申請を承認しました$/)).toHaveCount(0);
    });

    await test.step('確認で承認すると、承認したことを知らせる', async () => {
      await approveButton.click();
      await dialog
        .getByRole('button', { name: '承認する', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('status')).toHaveText(
        'つばささんの申請を承認しました',
      );
    });
  },
);

test(
  '承認待ちの申請は、件数を確かめ、理由を書いてまとめて拒否できる',
  {
    tag: [
      '@case:storybook-session-bulk-reject',
      '@variant:manager-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-sessions-参加申請管理--bulk-reject');
    const trigger = page.getByRole('button', {
      name: '承認待ちをすべて拒否する',
      exact: true,
    });
    const dialog = page.getByRole('alertdialog', {
      name: '承認待ち 4 件をすべて拒否しますか？',
      exact: true,
    });
    const cancel = dialog.getByRole('button', {
      name: 'キャンセル',
      exact: true,
    });

    await test.step('確認は「キャンセル」から始まり、Escと「キャンセル」で閉じ、申請は残る', async () => {
      await trigger.click();
      await expect(cancel).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await cancel.click();
      await expect(dialog).toHaveCount(0);
      expect(await visibleCardNames(page)).toHaveLength(4);
      await expect(page.getByText(/申請を拒否しました$/)).toHaveCount(0);
    });

    await test.step('理由を書くと、文字数が変わる', async () => {
      await trigger.click();
      await dialog
        .getByRole('textbox', { name: '拒否の理由', exact: true })
        .fill('日程が合わないため');
      await expect(dialog).toContainText('9 / 200文字');
    });

    await test.step('拒否すると、確認が閉じ、件数を知らせて見出しへフォーカスを移す', async () => {
      await dialog
        .getByRole('button', { name: 'すべて拒否する', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('status')).toHaveText(
        '4 件の申請を拒否しました',
      );
      await expect(
        page.getByRole('heading', { level: 1, name: '参加申請' }),
      ).toBeFocused();
    });
  },
);

test(
  '権限を確認できなかったときは、再試行でページを読み直す',
  {
    tag: [
      '@case:storybook-session-permission-retry',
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
