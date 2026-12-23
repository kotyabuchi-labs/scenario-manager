import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { MOBILE_DEVICE } from '../devices';
import { cleanupE2ESession, generateE2ESessionName } from '../helpers/cleanup';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionNewPage } from '../pages/session-new-page';
import { SessionsPage } from '../pages/sessions-page';

/**
 * セッションフローのE2Eテスト（認証必須）
 *
 * テストシナリオ:
 * 1. セッション作成 → 詳細ページ表示
 * 2. 詳細ページの構造確認（GMビュー）
 * 3. アクションボタンの表示
 * 4. 申請管理ページへの遷移
 * 5. 日程調整ページへの遷移
 * 6. セッションキャンセル
 * 7. セッション完了
 * 8. アクセシビリティ
 *
 * 注: 参加申請→承認→日程回答の完全フローは
 * 複数ユーザー（GM + PL）が必要なため、
 * 単一ユーザーで検証可能な範囲に限定しています。
 */

let createdSessionId: string | null = null;

test.describe('セッションフロー', () => {
  test.afterAll(async () => {
    if (createdSessionId) {
      await cleanupE2ESession(createdSessionId);
    }
  });

  test.describe('セッション作成 → 詳細ページ', () => {
    test(
      'セッションを作成して詳細ページに遷移する',
      {
        tag: [
          '@case:redesign-auth-session-flow',
          '@variant:create-to-detail',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const sessionNewPage = new SessionNewPage(page);
        await sessionNewPage.goto();

        const name = generateE2ESessionName('フローテスト');
        await sessionNewPage.fillMinimum(
          name,
          'E2Eテスト用のセッション。セッションフローの検証を行います。',
        );
        await sessionNewPage.submit();

        // 詳細ページにリダイレクトされる
        await expect(page).toHaveURL(/\/sessions\/[A-Z0-9]{26}$/);
        await expect(page).toHaveTitle(/セッション詳細/);

        // セッションIDを保存
        const url = page.url();
        const match = url.match(/\/sessions\/([A-Z0-9]{26})$/);
        createdSessionId = match?.[1] ?? null;
      },
    );
  });

  test.describe('セッション詳細ページ（GMビュー）', () => {
    test.beforeEach(async ({ page }) => {
      test.skip(
        !createdSessionId,
        'セッション作成テストが先に成功する必要があります',
      );
      const detailPage = new SessionDetailPage(page);
      await detailPage.goto(createdSessionId ?? '');
    });

    test(
      'セッション名がタイトルに表示される',
      {
        tag: [
          '@case:legacy-session-flow-title',
          '@variant:title',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await expect(detailPage.pageTitle).toContainText(/フローテスト/);
      },
    );

    test(
      '戻るリンクが機能する',
      {
        tag: [
          '@case:redesign-auth-session-flow',
          '@variant:back-link',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await page.setViewportSize(MOBILE_DEVICE.viewport);
        const detailPage = new SessionDetailPage(page);
        await detailPage.backLink.click();
        await expect(page).toHaveURL(/\/sessions/);
      },
    );

    test(
      'GM用の編集ボタンが表示される',
      {
        tag: [
          '@case:legacy-session-flow-edit-control',
          '@variant:edit-control',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await expect(detailPage.editButton).toBeVisible();
      },
    );

    test(
      '募集中フェーズでGM用アクションが表示される',
      {
        tag: [
          '@case:legacy-session-gm-actions',
          '@variant:default',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        const applicationsLink = detailPage.participantsSection.getByRole(
          'link',
          { name: '申請管理', exact: true },
        );
        await expect(applicationsLink).toBeVisible();
        await expect(applicationsLink).toBeEnabled();
        await expect(applicationsLink).toHaveAttribute(
          'href',
          /\/applications(?:\?.*)?$/,
        );

        await expect(detailPage.moreActionsButton).toBeVisible();
        await detailPage.clickMoreActionsMenu();
        const actionsMenu = detailPage.phaseSection.getByRole('menu');
        await expect(actionsMenu).toBeVisible();
        const scheduleAction = actionsMenu.getByRole('menuitem', {
          name: 'スケジュールを提出',
          exact: true,
        });
        await expect(scheduleAction).toBeVisible();
        await expect(scheduleAction).toBeEnabled();
        const cancelAction = actionsMenu.getByRole('menuitem', {
          name: 'セッションを取り消す',
          exact: true,
        });
        await expect(cancelAction).toBeVisible();
        await expect(cancelAction).toBeEnabled();
      },
    );

    test(
      '基本情報セクションが表示される',
      {
        tag: [
          '@case:legacy-session-basic-info',
          '@variant:default',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await expect(
          detailPage.basicInfoSection.getByText('公開範囲', { exact: true }),
        ).toBeVisible();
        await expect(
          detailPage.descriptionSection
            .getByRole('paragraph')
            .filter({ hasText: 'E2Eテスト用のセッション' }),
        ).toBeVisible();
      },
    );

    test(
      '参加者セクションが表示される',
      {
        tag: [
          '@case:redesign-auth-session-flow',
          '@variant:participants',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        // 作成者が参加者として表示される
        const detailPage = new SessionDetailPage(page);
        const hostCard = detailPage.participantsSection
          .getByRole('listitem')
          .filter({ has: page.getByText('主催', { exact: true }) });
        const roles = hostCard.getByTestId('badge');
        await expect(roles.filter({ hasText: /^主催$/ })).toBeVisible();
        await expect(roles.filter({ hasText: /^GM$/ })).toBeVisible();
        await expect(hostCard.getByTestId('avatar')).toHaveCSS('width', '40px');
      },
    );

    test(
      'GMメモセクションが表示される',
      {
        tag: [
          '@case:legacy-session-flow-gm-notes',
          '@variant:private-notes',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await expect(detailPage.gmNotesSection).toBeVisible();
        await expect(
          detailPage.gmNotesSection.getByText('主催者だけに表示'),
        ).toBeVisible();
      },
    );

    test(
      'タイムラインにセッション作成イベントがある',
      {
        tag: [
          '@case:legacy-session-timeline-created',
          '@variant:default',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await expect(
          detailPage.timelineSection
            .getByRole('paragraph')
            .filter({ hasText: /^セッションを作成$/ }),
        ).toBeVisible();
      },
    );
  });

  test.describe('サブページへの遷移', () => {
    test.beforeEach(async () => {
      test.skip(
        !createdSessionId,
        'セッション作成テストが先に成功する必要があります',
      );
    });

    test(
      '申請管理ページに遷移できる',
      {
        tag: [
          '@case:legacy-session-flow-applications-link',
          '@variant:applications-link',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await detailPage.goto(createdSessionId ?? '');
        await detailPage.clickApplicationsLink();
        await expect(page).toHaveURL(/\/applications(?:\?.*)?$/);
      },
    );

    test(
      '日程調整ページに遷移できる',
      {
        tag: [
          '@case:legacy-session-schedule-navigation',
          '@variant:default',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await detailPage.goto(createdSessionId ?? '');
        await detailPage.clickScheduleLink();
        await expect(page).toHaveURL(/\/schedule\/availability(?:\?.*)?$/);
      },
    );
  });

  test.describe('ダイアログ操作', () => {
    test.beforeEach(async ({ page }) => {
      test.skip(
        !createdSessionId,
        'セッション作成テストが先に成功する必要があります',
      );
      const detailPage = new SessionDetailPage(page);
      await detailPage.goto(createdSessionId ?? '');
    });

    test(
      'キャンセルダイアログが開閉できる',
      {
        tag: [
          '@case:legacy-session-cancel-dismiss',
          '@variant:default',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        const detailPage = new SessionDetailPage(page);
        await detailPage.clickCancelSessionButton();
        await expect(detailPage.cancelSessionDialog).toBeVisible();

        // セッションを取り消さず、継続する操作でダイアログだけを閉じる
        await detailPage.cancelSessionDialog
          .getByRole('button', { name: '戻る', exact: true })
          .click();
        await expect(detailPage.cancelSessionDialog).not.toBeVisible();
      },
    );
  });

  test.describe('アクセシビリティ', () => {
    test(
      'セッション詳細ページのa11y違反がない',
      {
        tag: [
          '@case:redesign-auth-session-flow',
          '@variant:detail-a11y',
          '@binding:main',
        ],
      },
      async ({ page, isMobile }) => {
        test.skip(
          !createdSessionId,
          'セッション作成テストが先に成功する必要があります',
        );
        const detailPage = new SessionDetailPage(page);
        await detailPage.goto(createdSessionId ?? '');
        // PC では詳細の左に縮めた一覧が出て、詳細より後に読み込みが終わることがある。
        // 読み込み中の骨組みはスクロール領域からはみ出すのにフォーカスできる要素が無く、
        // scrollable-region-focusable に当たるので、一覧が出てから検査する。
        // 骨組みが無いことを待つと、骨組みが出る前に通過してしまう。
        if (!isMobile) await new SessionsPage(page).waitForCompactList();

        const results = await new AxeBuilder({ page })
          .include('main')
          .disableRules(['color-contrast'])
          .analyze();
        expect(results.violations).toEqual([]);
      },
    );
  });
});
