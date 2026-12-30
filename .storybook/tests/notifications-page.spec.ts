import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const devices = [
  { variant: 'desktop', viewport: { width: 1920, height: 1080 } },
  { variant: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

const PAGE_STORY = 'pages-notifications-一覧';
const LOADING_STORY =
  'pages-notifications-一覧-components-notificationsloading';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

for (const { variant, viewport } of devices) {
  const suffix = variant === 'mobile' ? '-mobile' : '';

  test(
    `通知の画面・未ログイン・読み込み中・エラーを${viewport.width}pxで表示する`,
    {
      tag: [
        '@case:storybook-notifications-page',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);

      await test.step('通知の画面', async () => {
        await openStory(page, `${PAGE_STORY}--default${suffix}`);
        const main = page.getByRole('main');
        await expect(
          main.getByRole('heading', { level: 1, name: '通知', exact: true }),
        ).toBeVisible();
        await expect(
          main.getByText('未読 22件', { exact: true }),
        ).toBeVisible();
        // 種類は、PC では左の列、スマホでは一覧の上のチェックボックスで選ぶ
        const categoryPanel = main.getByRole('heading', {
          level: 2,
          name: '通知の種類',
        });
        const categoryChecks = main.getByRole('group', {
          name: '表示する種類',
        });
        if (variant === 'desktop') {
          await expect(categoryPanel).toBeVisible();
          await expect(categoryChecks).toBeHidden();
        } else {
          await expect(categoryPanel).toBeHidden();
          await expect(categoryChecks).toBeVisible();
        }
        // 最初は未読だけを出す（未読はどれも今日の通知）
        const views = main.getByRole('group', { name: '表示する通知' });
        await expect(
          views.getByRole('button', { name: '未読だけ', exact: true }),
        ).toHaveAttribute('aria-pressed', 'true');
        await expect(
          main.getByRole('region', { name: '今日', exact: true }),
        ).toBeVisible();
        await expect(
          main.getByRole('region', { name: '昨日', exact: true }),
        ).toHaveCount(0);

        await views
          .getByRole('button', { name: 'すべて', exact: true })
          .click();
        for (const label of ['今日', '昨日', '今週', 'それより前']) {
          const group = main.getByRole('region', { name: label, exact: true });
          await expect(
            group.getByRole('heading', { name: label }),
          ).toBeVisible();
          await expect(group.getByRole('link').first()).toBeVisible();
        }
        // 「未読だけ」に戻すと、既読だけの日のまとまりが消える
        await views
          .getByRole('button', { name: '未読だけ', exact: true })
          .click();
        await expect(
          main.getByRole('region', { name: '昨日', exact: true }),
        ).toHaveCount(0);
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(viewport.width);
      });

      await test.step('もっと見る', async () => {
        await openStory(page, `${PAGE_STORY}--many${suffix}`);
        const list = page.getByRole('main');
        const rows = list
          .getByRole('listitem')
          .filter({ has: page.getByRole('link') });
        await expect(rows).toHaveCount(30);
        await list
          .getByRole('button', { name: 'もっと見る', exact: true })
          .click();
        await expect(rows).toHaveCount(31);
        await expect(
          list.getByRole('button', { name: 'もっと見る', exact: true }),
        ).toHaveCount(0);
      });

      await test.step('未読の通知が無いとき', async () => {
        await openStory(page, `${PAGE_STORY}--all-read`);
        const main = page.getByRole('main');
        await expect(main.getByText('未読の通知はありません')).toBeVisible();
        await main
          .getByRole('button', { name: 'すべての通知を見る', exact: true })
          .click();
        await expect(main.getByText('未読の通知はありません')).toHaveCount(0);
        await expect(
          main.getByRole('region', { name: '今日', exact: true }),
        ).toBeVisible();
      });

      await test.step('未ログイン', async () => {
        await openStory(page, `${PAGE_STORY}--guest${suffix}`);
        const main = page.getByRole('main');
        const dialog = page.getByRole('dialog', {
          name: 'ログイン / 新規登録',
          exact: true,
        });
        // 開いた直後に案内のダイアログが自動で開くので、閉じてから画面を確かめる
        await expect(dialog).toContainText('通知を見るにはログインが必要です');
        await dialog
          .getByRole('button', { name: 'あとで', exact: true })
          .click();
        await expect(dialog).toBeHidden();
        await expect(
          main.getByText('通知を見るにはログインが必要です'),
        ).toBeVisible();
        await expect(main.getByRole('region', { name: '今日' })).toHaveCount(0);
        await expect(main.getByText('未読', { exact: true })).toHaveCount(0);
        await expect(
          main.getByRole('link', { name: 'トップへ戻る', exact: true }),
        ).toHaveAttribute('href', '/');

        await main
          .getByRole('button', { name: 'ログイン / 新規登録', exact: true })
          .click();
        await expect(dialog).toBeVisible();
        await dialog
          .getByRole('button', { name: 'あとで', exact: true })
          .click();
        await expect(dialog).toBeHidden();
      });

      await test.step('読み込み中', async () => {
        await openStory(
          page,
          `${LOADING_STORY}--${variant === 'mobile' ? 'mobile' : 'default'}`,
        );
        const status = page.getByRole('status', {
          name: '通知を読み込み中',
          exact: true,
        });
        await expect(status).toBeVisible();
        await expect(
          status.locator(':scope > [inert][aria-hidden="true"]'),
        ).toBeVisible();
      });

      await test.step('エラー', async () => {
        await openStory(page, `${PAGE_STORY}--failed${suffix}`);
        const alert = page.getByRole('alert');
        await expect(
          alert.getByText('通知を取得できませんでした', { exact: true }),
        ).toBeVisible();
        const counter = page.locator('[data-retry-count]');
        await expect(counter).toHaveAttribute('data-retry-count', '0');
        await alert
          .getByRole('button', { name: '再試行', exact: true })
          .click();
        await expect(counter).toHaveAttribute('data-retry-count', '1');
      });
    },
  );
}

const READ_ERROR = '通知を既読にできませんでした';

for (const { variant, viewport } of devices) {
  const suffix = variant === 'mobile' ? '-mobile' : '';

  test(
    `通知の画面で通知を既読にする操作を${viewport.width}pxで確かめる`,
    {
      tag: [
        '@case:storybook-notifications-read',
        `@variant:${variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      const main = page.getByRole('main');
      const categories = main.getByRole('list', { name: '通知の種類' });
      const markAll = main.getByRole('button', {
        name: 'すべて既読にする',
        exact: true,
      });
      const unreadRows = main
        .getByRole('listitem')
        .filter({ hasText: /未読$/ });
      const toggleCheck = (name: string) =>
        main
          .getByRole('group', { name: '表示する種類' })
          .getByText(name)
          .click();

      await test.step('種類の中ですべて既読にする', async () => {
        await openStory(page, `${PAGE_STORY}--default${suffix}`);
        if (variant === 'desktop') {
          await categories
            .getByRole('button', { name: /^フィードバック/ })
            .click();
        } else {
          await toggleCheck('セッション');
        }
        await expect(unreadRows.first()).toBeVisible();
        await markAll.click();
        await expect(main.getByText('未読の通知はありません')).toBeVisible();
        await expect(markAll).toBeDisabled();
        // ほかの種類の未読は残る
        if (variant === 'desktop') {
          await categories.getByRole('button', { name: /^セッション/ }).click();
        } else {
          await toggleCheck('セッション');
          await toggleCheck('フィードバック');
        }
        await expect(unreadRows.first()).toBeVisible();
        await expect(markAll).toBeEnabled();
      });

      await test.step('未読が無いと押せない', async () => {
        await openStory(page, `${PAGE_STORY}--all-read`);
        await expect(markAll).toBeDisabled();
      });

      await test.step('行を押すと既読になる', async () => {
        await openStory(page, `${PAGE_STORY}--default${suffix}`);
        await main
          .getByRole('group', { name: '表示する通知' })
          .getByRole('button', { name: 'すべて', exact: true })
          .click();
        const before = await unreadRows.count();
        const opened = unreadRows.first();
        const title = await opened.locator('[data-part="title"]').innerText();
        const link = opened.getByRole('link');
        await expect(link).toHaveAttribute(
          'href',
          '/sessions/session-library/applications',
        );
        await link.click();
        await expect(unreadRows).toHaveCount(before - 1);
        // 押したその行が、既読の表示（「未読」が付かない）になる
        const openedRow = main.getByRole('listitem').filter({ hasText: title });
        await expect(openedRow).toHaveCount(1);
        await expect(openedRow).not.toHaveText(/未読$/);
        await expect(
          main.getByText(`未読 ${before - 1}件`, { exact: true }),
        ).toBeVisible();
      });

      await test.step('移る先の無い通知の行は、リンクにもボタンにもしない', async () => {
        const left = main
          .getByRole('listitem')
          .filter({ hasText: '「深海卓」の GM が交代しました' });
        await expect(left).toHaveCount(2);
        // 全体公開のセッションの行だけが、詳細へのリンクになる
        await expect(left.getByRole('link')).toHaveCount(1);
        await expect(left.getByRole('link')).toHaveAttribute(
          'href',
          '/sessions/session-deepsea',
        );
        await expect(left.getByRole('button')).toHaveCount(0);
      });

      await test.step('既読にできなかったら未読に戻し、上部で知らせる', async () => {
        await openStory(page, `${PAGE_STORY}--mark-read-failed${suffix}`);
        await main
          .getByRole('group', { name: '表示する通知' })
          .getByRole('button', { name: 'すべて', exact: true })
          .click();
        const before = await unreadRows.count();
        await unreadRows.first().getByRole('link').click();
        await expect(page.getByText(READ_ERROR)).toBeVisible();
        await expect(unreadRows).toHaveCount(before);
        await expect(
          main.getByText(`未読 ${before}件`, { exact: true }),
        ).toBeVisible();
      });
    },
  );
}

test(
  '通知の画面の左の列で、種類を選んで一覧を絞り込む',
  {
    tag: [
      '@case:storybook-notifications-category',
      '@variant:desktop',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(devices[0].viewport);
    await openStory(page, `${PAGE_STORY}--default`);
    const main = page.getByRole('main');
    const categories = main.getByRole('list', { name: '通知の種類' });
    const feedbackRow = main
      .getByRole('listitem')
      .filter({ hasText: '運営がコメントしました' })
      .first();
    const sessionRow = main
      .getByRole('listitem')
      .filter({ hasText: '参加を申請しました' })
      .first();

    for (const { name, shown } of [
      { name: /^フィードバック/, shown: [feedbackRow] },
      { name: /^セッション/, shown: [sessionRow] },
      { name: /^すべて/, shown: [feedbackRow, sessionRow] },
    ]) {
      const button = categories.getByRole('button', { name });
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(
        categories.getByRole('button', { pressed: true }),
      ).toHaveCount(1);
      for (const row of [feedbackRow, sessionRow]) {
        await expect(row).toBeVisible({ visible: shown.includes(row) });
      }
    }
  },
);

test(
  'スマホの通知の画面で、種類のチェックボックスで一覧を絞り込む',
  {
    tag: [
      '@case:storybook-notifications-category-checks',
      '@variant:mobile',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(devices[1].viewport);
    await openStory(page, `${PAGE_STORY}--default-mobile`);
    const main = page.getByRole('main');
    const checks = main.getByRole('group', { name: '表示する種類' });
    const feedback = checks.getByRole('checkbox', { name: /^フィードバック/ });
    const session = checks.getByRole('checkbox', { name: /^セッション/ });
    const feedbackRow = main
      .getByRole('listitem')
      .filter({ hasText: '運営がコメントしました' })
      .first();
    const sessionRow = main
      .getByRole('listitem')
      .filter({ hasText: '参加を申請しました' })
      .first();

    // 最初はどちらも選ばれている
    await expect(feedback).toBeChecked();
    await expect(session).toBeChecked();
    await expect(feedbackRow).toBeVisible();
    await expect(sessionRow).toBeVisible();

    await checks.getByText('フィードバック').click();
    await expect(feedback).not.toBeChecked();
    await expect(feedbackRow).toBeHidden();
    await expect(sessionRow).toBeVisible();

    // 1つも選んでいないと、1件も出さない
    await checks.getByText('セッション').click();
    await expect(session).not.toBeChecked();
    await expect(main.getByText('通知の種類が選ばれていません')).toBeVisible();
    await expect(sessionRow).toBeHidden();
    await expect(
      main.getByRole('button', { name: 'すべて既読にする', exact: true }),
    ).toBeDisabled();

    await checks.getByText('フィードバック').click();
    await expect(feedbackRow).toBeVisible();
    await expect(sessionRow).toBeHidden();

    // 空の表示の「すべての種類を選択」で、どちらも選び直す
    await checks.getByText('フィードバック').click();
    await main
      .getByRole('button', { name: 'すべての種類を選択', exact: true })
      .click();
    await expect(feedback).toBeChecked();
    await expect(session).toBeChecked();
    await expect(feedbackRow).toBeVisible();
    await expect(sessionRow).toBeVisible();
  },
);
