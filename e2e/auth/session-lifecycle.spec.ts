import { expect, test } from '@playwright/test';

import { cleanupE2ESession, generateE2ESessionName } from '../helpers/cleanup';
import { getNextWeekDateTimeLocal } from '../helpers/datetime';
import { AvailabilityPage } from '../pages/availability-page';
import { ScheduleConfirmPage } from '../pages/schedule-confirm-page';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionNewPage } from '../pages/session-new-page';

/**
 * セッションライフサイクルのE2Eテスト（認証必須・シリアル実行）
 *
 * フェーズ遷移を順番に検証する:
 * 1. RECRUITING フェーズの表示確認
 * 2. スケジュール提出
 * 3. 募集締切（RECRUITING -> PREPARATION）
 * 4. PREPARATION フェーズでの日程確定
 * 5. キャンセル操作
 *
 * 注: テスト間でフェーズ状態が引き継がれるため、シリアル実行が必須。
 */

let sessionId: string;
let sessionDetailPage: SessionDetailPage;
let availabilityPage: AvailabilityPage;
let scheduleConfirmPage: ScheduleConfirmPage;

test.describe('セッションライフサイクル', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: 'e2e/.auth/user.json',
    });
    const page = await context.newPage();
    const sessionNewPage = new SessionNewPage(page);
    await sessionNewPage.goto();

    const name = generateE2ESessionName('lifecycle');
    await sessionNewPage.fillMinimum(name, 'ライフサイクルテスト用セッション');
    await sessionNewPage.submit();
    await page.waitForURL(/\/sessions\/(?!new$)[^/]+$/);

    sessionId = page.url().match(/\/sessions\/([^/]+)/)?.[1] ?? '';
    await page.close();
    await context.close();
  });

  test.afterAll(async () => {
    await cleanupE2ESession(sessionId);
  });

  test.describe('RECRUITING フェーズ', () => {
    test.beforeEach(async ({ page }) => {
      sessionDetailPage = new SessionDetailPage(page);
      await sessionDetailPage.goto(sessionId);
    });

    test(
      'フェーズステッパーに「募集中」が表示される',
      {
        tag: [
          '@case:legacy-session-current-phase',
          '@variant:recruiting',
          '@binding:main',
        ],
      },
      async () => {
        await expect(
          sessionDetailPage.phaseSection.locator('[aria-current="step"]'),
        ).toHaveText('1募集中');
      },
    );

    test(
      '「募集を締め切る」ボタンが表示される',
      {
        tag: [
          '@case:legacy-session-recruit-close-control',
          '@variant:visible',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await expect(
          page.getByRole('button', { name: '募集を締め切る' }),
        ).toBeVisible();
      },
    );

    test(
      '「申請管理」「スケジュールを提出」が利用可能',
      {
        tag: [
          '@case:legacy-session-recruit-owner-controls',
          '@variant:recruiting-links',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await expect(
          page.getByRole('link', { name: '申請管理' }),
        ).toBeVisible();
        await sessionDetailPage.clickMoreActionsMenu();
        await expect(
          page.getByRole('menuitem', { name: 'スケジュールを提出' }),
        ).toBeVisible();
        await page.keyboard.press('Escape');
      },
    );

    test(
      '「セッションを取り消す」がメニュー内に表示される',
      {
        tag: [
          '@case:legacy-session-cancel-menu-control',
          '@variant:visible',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await sessionDetailPage.clickMoreActionsMenu();
        await expect(
          page.getByRole('menuitem', {
            name: 'セッションを取り消す',
            exact: true,
          }),
        ).toBeVisible();
      },
    );
  });

  test.describe('スケジュール提出', () => {
    test(
      'スケジュールを追加して保存できる',
      {
        tag: [
          '@case:legacy-session-confirm-recommendation',
          '@variant:submit-availability',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        availabilityPage = new AvailabilityPage(page);
        await availabilityPage.goto(sessionId);

        const start = getNextWeekDateTimeLocal(0, 14, 0);
        const end = getNextWeekDateTimeLocal(0, 16, 0);
        await availabilityPage.addTimeBlock(start, end);
        await availabilityPage.save();
        await expect(availabilityPage.successMessage).toBeVisible();
      },
    );
  });

  test.describe('募集締切（RECRUITING → PREPARATION）', () => {
    test(
      '募集を締め切るとPREPARATIONフェーズに遷移する',
      {
        tag: [
          '@case:legacy-session-close-recruiting',
          '@variant:preparation',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        sessionDetailPage = new SessionDetailPage(page);
        await sessionDetailPage.goto(sessionId);

        await page.getByRole('button', { name: '募集を締め切る' }).click();
        await page
          .getByRole('alertdialog', { name: '募集を締め切りますか？' })
          .getByRole('button', { name: '締め切る', exact: true })
          .click();
        // 成功メッセージを待つ
        await expect(
          page.getByText('募集を締め切りました。準備フェーズに移行しました'),
        ).toBeVisible();
        // フェーズが更新されたことを確認
        await expect(
          sessionDetailPage.phaseSection.locator('[aria-current="step"]'),
        ).toHaveText('2準備中');
      },
    );
  });

  test.describe('日程確定（PREPARATION フェーズ）', () => {
    test(
      '日程確定ページにアクセスできる',
      {
        tag: [
          '@case:legacy-session-preparation-confirm-page',
          '@variant:access',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        scheduleConfirmPage = new ScheduleConfirmPage(page);
        await scheduleConfirmPage.goto(sessionId);
        await expect(scheduleConfirmPage.pageTitle).toBeVisible();
        await expect(scheduleConfirmPage.backLink).toHaveAttribute(
          'href',
          `/sessions/${sessionId}`,
        );
      },
    );

    test(
      '日程確定ページの構造が正しい',
      {
        tag: [
          '@case:legacy-session-preparation-confirm-page',
          '@variant:calendar',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        scheduleConfirmPage = new ScheduleConfirmPage(page);
        await scheduleConfirmPage.goto(sessionId);
        // カレンダータイトルが表示されること
        await expect(scheduleConfirmPage.calendarTitle).toBeVisible();
      },
    );

    test(
      'おすすめ候補を選択して日程を確定できる',
      {
        tag: [
          '@case:legacy-session-confirm-recommendation',
          '@variant:recommendation',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        scheduleConfirmPage = new ScheduleConfirmPage(page);
        await scheduleConfirmPage.goto(sessionId);

        await expect(scheduleConfirmPage.confirmButton).toBeVisible();
        const recommendationToggle = page.getByRole('button', {
          name: /^おすすめ \(\d+\)$/,
        });
        const hasDrawer = await recommendationToggle.isVisible();

        if (hasDrawer) {
          await recommendationToggle.click();
        }

        // 必須参加者はGMだけで、提出した時間からおすすめ候補が生成される
        const firstRecommendation = page
          .getByRole('button')
          .filter({ hasText: /必須参加者 \d+\/\d+/ })
          .first();
        await expect(firstRecommendation).toBeVisible();
        await firstRecommendation.click();

        if (hasDrawer) {
          // ドロワーを閉じる
          await page.keyboard.press('Escape');
        }

        await scheduleConfirmPage.confirm();
        await expect(scheduleConfirmPage.successMessage).toBeVisible();
      },
    );
  });

  test.describe('キャンセル操作', () => {
    test(
      'セッションをキャンセルできる',
      {
        tag: [
          '@case:legacy-session-cancel-confirmation',
          '@variant:cancelled',
          '@binding:main',
        ],
      },
      async ({ page }) => {
        sessionDetailPage = new SessionDetailPage(page);
        await sessionDetailPage.goto(sessionId);

        // メニューを開いてキャンセルをクリック
        await sessionDetailPage.clickMoreActionsMenu();
        await page
          .getByRole('menuitem', { name: 'セッションを取り消す', exact: true })
          .click();

        // キャンセルダイアログの操作
        const dialog = sessionDetailPage.cancelSessionDialog;
        await expect(dialog).toBeVisible();
        // 確認の言葉を入力してから取り消す。理由は任意。
        await dialog
          .getByRole('textbox', {
            name: '確認のため「取り消す」と入力してください',
          })
          .fill('取り消す');
        await dialog
          .getByRole('button', { name: 'セッションを取り消す', exact: true })
          .click();

        // フェーズが「キャンセル」に変更されることを検証
        await expect(
          sessionDetailPage.phaseSection.getByText(
            /^このセッションはキャンセルされました。/,
          ),
        ).toBeVisible();
      },
    );
  });
});
