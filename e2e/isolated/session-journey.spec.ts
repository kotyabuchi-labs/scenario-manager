import { expect, sessionJourneyTest as test } from '../fixtures/test';
import {
  longDateLabel,
  openApplications,
  openHistoryDetail,
  openRecruitment,
  publishRecruitment,
  submitGmAvailabilityAndClose,
  submitPlayerAvailability,
  tokyoTime,
} from '../helpers/session-journey';
import { ApplicationsPage } from '../pages/applications-page';
import { NotificationsPage } from '../pages/notifications-page';
import { ScheduleConfirmPage } from '../pages/schedule-confirm-page';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionsPage } from '../pages/sessions-page';

test.use({ timezoneId: 'Asia/Tokyo' });

test(
  'GMが募集を出し、PLが参加して日程を決め、遊び終えた記録が2人の履歴に残る',
  {
    tag: ['@case:session-journey', '@variant:complete', '@binding:main'],
  },
  async ({ sessionJourneyFixture, asActor }) => {
    // 2人の操作を最初から最後まで通すので、1画面のテストより長くかかる。
    test.setTimeout(180_000);
    const { scenarioId, scenarioName, startSession } = sessionJourneyFixture;
    const sessionName = `通しの卓 ${scenarioId}`;
    const message = `はじめまして、よろしくお願いします ${scenarioId}`;
    const gm = await (await asActor('creator-only')).newPage();
    const pl = await (await asActor('applicant')).newPage();
    const gmDetail = new SessionDetailPage(gm);
    const applications = new ApplicationsPage(gm);
    const plDetail = new SessionDetailPage(pl);
    const currentPhase = gmDetail.phaseSection.locator('[aria-current="step"]');
    // 途中で日付が変わっても日程がずれないよう、基準の時刻は1回だけ読む。
    const now = Date.now();
    // PL は 13:00〜18:00、GM は 14:00〜20:00 が空いているので、重なるのは 14:00〜18:00
    const playerFreeFrom = tokyoTime(now, 7, 13);
    const gmFreeUntil = tokyoTime(now, 7, 20);
    const shared = {
      startAt: tokyoTime(now, 7, 14),
      endAt: tokyoTime(now, 7, 18),
    };
    const playedAt = tokyoTime(now, -1, 14);
    const session = { sessionId: '', sessionName };

    await test.step('GMがシナリオを選んで募集を出す', async () => {
      session.sessionId = await publishRecruitment(gm, {
        sessionName,
        scenario: { id: scenarioId, name: scenarioName },
      });
      await expect(currentPhase).toHaveText('1募集中');
    });

    await test.step('PLが募集を見つけて参加を申請する', async () => {
      const recruitments = await openRecruitment(pl, session);
      await expect(recruitments.detailPane).toContainText(scenarioName);
      await recruitments.applyAsPlayer(message);
    });

    await test.step('GMが届いたメッセージを読んで承認する', async () => {
      await openApplications(gm, session.sessionId);
      await expect(
        applications.applicationCards.filter({ hasText: message }),
      ).toHaveCount(1);
      await applications.approve('E2E applicant');
    });

    await test.step('PLが承認の通知から開き、空いている時間を出す', async () => {
      await submitPlayerAvailability(pl, sessionName, {
        startAt: playerFreeFrom,
        endAt: shared.endAt,
      });
    });

    await test.step('GMも空いている時間を出し、募集を締め切る', async () => {
      await submitGmAvailabilityAndClose(gm, session.sessionId, {
        startAt: shared.startAt,
        endAt: gmFreeUntil,
      });
      await expect(currentPhase).toHaveText('2準備中');
    });

    await test.step('GMが2人の空きが重なる候補で日程を確定する', async () => {
      const confirm = new ScheduleConfirmPage(gm);
      await confirm.goto(session.sessionId);
      await confirm.selectFirstRecommendation();
      await confirm.expectCandidates([shared]);
      await confirm.confirm();
      await expect(confirm.successMessage).toBeVisible();
    });

    await test.step('PLが日程の決まった通知から開き、日時を確かめる', async () => {
      const notifications = new NotificationsPage(pl);
      await notifications.goto();
      const row = notifications.rows.filter({
        hasText: `「${sessionName}」の日程が決まりました`,
      });
      await expect(row).toContainText(
        `${longDateLabel(shared.startAt)} 14:00〜18:00`,
      );
      await row.getByRole('link').click();
      await expect(plDetail.pageTitle).toHaveText(sessionName);
      const detail = new SessionsPage(pl).detailPane;
      await expect(detail.getByText('準備中', { exact: true })).toBeVisible();
      await expect(
        detail
          .getByRole('definition')
          .filter({ hasText: longDateLabel(shared.startAt) }),
      ).toBeVisible();
      await expect(
        detail.getByRole('definition').filter({ hasText: '14:00〜18:00' }),
      ).toBeVisible();
    });

    await test.step('開催の時刻を過ぎる', async () => {
      await startSession(session.sessionId, playedAt);
      await gmDetail.goto(session.sessionId);
      await expect(currentPhase).toHaveText('3進行中');
    });

    await test.step('GMがセッションを完了にする', async () => {
      await gmDetail.clickCompleteButton();
      const dialog = gmDetail.completeSessionDialog;
      await dialog
        .getByRole('button', { name: '完了する', exact: true })
        .click();
      await expect(dialog.getByText('セッションが完了しました')).toBeVisible();
      await dialog.getByRole('button', { name: 'あとで', exact: true }).click();
      await expect(dialog).toBeHidden();
    });

    for (const { page, role, self } of [
      { page: pl, role: 'あなたはPL', self: 'E2E applicant' },
      { page: gm, role: 'あなたはGM', self: 'E2E creator-only' },
    ])
      await test.step(`${role}の履歴に、遊んだ日と一緒に遊んだ人が残る`, async () => {
        const detail = await openHistoryDetail(page, session);
        await expect(detail.getByText(role, { exact: true })).toBeVisible();
        await expect(
          detail.getByRole('heading', {
            level: 1,
            name: sessionName,
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          detail.getByText(longDateLabel(playedAt), { exact: true }),
        ).toBeVisible();
        const companions = detail
          .getByRole('region', { name: 'いっしょに遊んだ人', exact: true })
          .getByRole('listitem');
        await expect(companions).toHaveCount(2);
        await expect(
          companions.filter({ hasText: `${self}（あなた）` }),
        ).toHaveCount(1);
      });
  },
);

test(
  '申請の取り消し・日程の変更・中止が、相手の画面と通知に届く',
  {
    tag: [
      '@case:session-journey-cancelled',
      '@variant:cancelled',
      '@binding:main',
    ],
  },
  async ({ sessionJourneyFixture, asActor }) => {
    test.setTimeout(180_000);
    const { scenarioId, scenarioName } = sessionJourneyFixture;
    const sessionName = `中止になる卓 ${scenarioId}`;
    const session = { sessionId: '', sessionName };
    const gm = await (await asActor('creator-only')).newPage();
    const pl = await (await asActor('applicant')).newPage();
    const gmDetail = new SessionDetailPage(gm);
    const applications = new ApplicationsPage(gm);
    const plNotifications = new NotificationsPage(pl);
    const now = Date.now();
    const first = {
      startAt: tokyoTime(now, 7, 14),
      endAt: tokyoTime(now, 7, 18),
    };
    const changed = {
      startAt: tokyoTime(now, 9, 19),
      endAt: tokyoTime(now, 9, 21),
    };
    const dateRow = plNotifications.unreadRows.filter({
      hasText: `「${sessionName}」の日程が決まりました`,
    });

    await test.step('GMが募集を出し、PLが申請する', async () => {
      session.sessionId = await publishRecruitment(gm, {
        sessionName,
        scenario: { id: scenarioId, name: scenarioName },
      });
      const recruitments = await openRecruitment(pl, session);
      await recruitments.applyAsPlayer('予定を確認しながら申請します');
      await openApplications(gm, session.sessionId);
      await expect(applications.applicationCards).toHaveCount(1);
    });

    await test.step('PLが申請を取り消すと、GMの申請管理から消える', async () => {
      const recruitments = new SessionsPage(pl);
      await recruitments.cancelApplication();
      await expect(recruitments.recruitmentApplyHeading).toBeVisible();
      await gm.reload();
      await expect(applications.statusOption('承認待ち')).toHaveAccessibleName(
        /0件/,
      );
      await expect(applications.applicationCards).toHaveCount(0);
    });

    await test.step('PLが申請し直し、2人の空きから日程が決まる', async () => {
      const message = '予定が空いたので、もう一度申請します';
      const recruitments = await openRecruitment(pl, session);
      await recruitments.applyAsPlayer(message);
      await openApplications(gm, session.sessionId);
      await expect(
        applications.applicationCards.filter({ hasText: message }),
      ).toHaveCount(1);
      await applications.approve('E2E applicant');
      await submitPlayerAvailability(pl, sessionName, first);
      await submitGmAvailabilityAndClose(gm, session.sessionId, first);
      const confirm = new ScheduleConfirmPage(gm);
      await confirm.goto(session.sessionId);
      await confirm.selectFirstRecommendation();
      await confirm.expectCandidates([first]);
      await confirm.confirm();
      await expect(confirm.successMessage).toBeVisible();
      await plNotifications.goto();
      await expect(dateRow).toHaveCount(1);
      await expect(dateRow).toContainText(
        `${longDateLabel(first.startAt)} 14:00〜18:00`,
      );
      await dateRow.getByRole('link').click();
      await expect(new SessionDetailPage(pl).pageTitle).toHaveText(sessionName);
      // 開いた通知が既読になってから日程を変える。このあとの未読の1件は、新しくできた通知だと分かる。
      await expect(async () => {
        await plNotifications.goto();
        await expect(plNotifications.unreadCount(0)).toBeVisible();
        await expect(dateRow).toHaveCount(0);
      }).toPass();
    });

    await test.step('GMが日程を変えると、PLに新しい日時が届く', async () => {
      await gmDetail.goto(session.sessionId);
      await gmDetail.phaseSection
        .getByRole('link', { name: '確定日程を編集', exact: true })
        .click();
      const confirm = new ScheduleConfirmPage(gm);
      await confirm.expectCandidates([first]);
      await confirm.removeAllTimeBlocks();
      await confirm.addTimeBlock(changed);
      await confirm.expectCandidates([changed]);
      await confirm.confirm();
      await expect(confirm.successMessage).toBeVisible();

      await plNotifications.goto();
      await expect(dateRow).toHaveCount(1);
      await expect(dateRow).toContainText(
        `${longDateLabel(changed.startAt)} 19:00〜21:00`,
      );
    });

    await test.step('GMがセッションを取り消す', async () => {
      await gmDetail.goto(session.sessionId);
      await gmDetail.cancelSession('体調不良のため');
    });

    await test.step('PLが中止の通知を受け取る', async () => {
      await plNotifications.goto();
      const row = plNotifications.unreadRows.filter({
        hasText: `「${sessionName}」が中止になりました`,
      });
      await expect(row).toHaveCount(1);
      await row.getByRole('link').click();
      await expect(pl).toHaveURL(
        (url) => url.pathname === `/sessions/${session.sessionId}`,
      );
      await expect(new SessionsPage(pl).detailPane).toContainText(sessionName);
    });

    for (const { page, role } of [
      { page: pl, role: 'あなたはPL' },
      { page: gm, role: 'あなたはGM' },
    ])
      await test.step(`${role}の履歴に、中止として残る`, async () => {
        const detail = await openHistoryDetail(page, session);
        await expect(detail.getByText('中止', { exact: true })).toBeVisible();
        await expect(detail.getByText(role, { exact: true })).toBeVisible();
      });
  },
);
