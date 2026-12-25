import { expect, sessionJourneyTest as test } from '../fixtures/test';
import { toScheduleInput } from '../helpers/schedule-confirmation';
import { ApplicationsPage } from '../pages/applications-page';
import { AvailabilityPage } from '../pages/availability-page';
import { NotificationsPage } from '../pages/notifications-page';
import { ScheduleConfirmPage } from '../pages/schedule-confirm-page';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionNewPage } from '../pages/session-new-page';
import { SessionsPage } from '../pages/sessions-page';

const DAY_MS = 24 * 60 * 60_000;

test.use({ timezoneId: 'Asia/Tokyo' });

/** now の日本時間の日付から days 日ずらした日の hour 時を ISO 文字列にする。 */
const tokyoTime = (now: number, days: number, hour: number) => {
  const day = toScheduleInput(
    new Date(now + days * DAY_MS).toISOString(),
  ).slice(0, 10);
  return new Date(
    `${day}T${String(hour).padStart(2, '0')}:00:00+09:00`,
  ).toISOString();
};

/** 画面の「12月7日（土）」の形にする。 */
const longDateLabel = (iso: string) => {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('ja-JP', {
      ...options,
      timeZone: 'Asia/Tokyo',
    }).format(new Date(iso));
  return `${part({ month: 'long' })}${part({ day: 'numeric' })}（${part({ weekday: 'short' })}）`;
};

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
    let sessionId = '';

    await test.step('GMがシナリオを選んで募集を出す', async () => {
      const form = new SessionNewPage(gm);
      await form.goto();
      await form.fillMinimum(sessionName, '初心者歓迎の卓です。');
      await form.selectScenario({ id: scenarioId, name: scenarioName });
      await form.additionalPlayersInput.fill('1');
      await form.submit();
      await expect(gmDetail.pageTitle).toHaveText(sessionName);
      await expect(currentPhase).toHaveText('1募集中');
      sessionId = new URL(gm.url()).pathname.split('/').at(-1) ?? '';
    });

    await test.step('PLが募集を見つけて参加を申請する', async () => {
      const recruitments = new SessionsPage(pl);
      await recruitments.goto();
      await recruitments.search(sessionName);
      await expect(recruitments.recruitmentCards).toHaveCount(1);
      await recruitments.recruitmentCards.getByRole('link').click();
      await expect(pl).toHaveURL(
        (url) => url.pathname === `/recruitments/${sessionId}`,
      );
      await expect(recruitments.recruitmentApplyHeading).toBeVisible();
      await expect(recruitments.detailPane).toContainText(scenarioName);
      await recruitments.detailPane
        .getByRole('textbox', { name: /^GMへのメッセージ/ })
        .fill(message);
      await recruitments.detailPane
        .getByRole('button', { name: 'プレイヤーとして申請する', exact: true })
        .click();
      await expect(
        pl.getByRole('heading', { name: '参加申請の承認をお待ちください' }),
      ).toBeVisible();
    });

    await test.step('GMが届いたメッセージを読んで承認する', async () => {
      await gmDetail.goto(sessionId);
      await gmDetail.clickApplicationsLink();
      const applications = new ApplicationsPage(gm);
      const card = applications.applicationCards.filter({ hasText: message });
      await expect(card).toHaveCount(1);
      await card
        .getByRole('button', {
          name: 'E2E applicantの申請を承認する',
          exact: true,
        })
        .click();
      await expect(
        gm.getByText('E2E applicantさんの申請を承認しました', { exact: true }),
      ).toBeAttached();
    });

    await test.step('PLが承認の通知から開き、空いている時間を出す', async () => {
      const notifications = new NotificationsPage(pl);
      await notifications.goto();
      await notifications.rows
        .filter({ hasText: `「${sessionName}」への参加が承認されました` })
        .getByRole('link')
        .click();
      const availability = new AvailabilityPage(pl);
      await expect(availability.pageTitle).toBeVisible();
      await availability.addTimeBlock(
        toScheduleInput(playerFreeFrom),
        toScheduleInput(shared.endAt),
      );
      await availability.save();
      await expect(availability.successMessage).toBeVisible();
    });

    await test.step('GMも空いている時間を出し、募集を締め切る', async () => {
      await gmDetail.goto(sessionId);
      await gmDetail.clickScheduleLink();
      const availability = new AvailabilityPage(gm);
      await availability.addTimeBlock(
        toScheduleInput(shared.startAt),
        toScheduleInput(gmFreeUntil),
      );
      await availability.save();
      await expect(availability.successMessage).toBeVisible();

      await gmDetail.goto(sessionId);
      await gmDetail.closeRecruiting();
      await expect(currentPhase).toHaveText('2準備中');
    });

    await test.step('GMが2人の空きが重なる候補で日程を確定する', async () => {
      const confirm = new ScheduleConfirmPage(gm);
      await confirm.goto(sessionId);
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
      await startSession(sessionId, playedAt);
      await gmDetail.goto(sessionId);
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
        const sessions = new SessionsPage(page);
        await sessions.gotoPersonal('history');
        await page
          .getByRole('main')
          .getByRole('link', { name: new RegExp(sessionName) })
          .filter({ visible: true })
          .click();
        await expect(page).toHaveURL(
          (url) => url.pathname === `/sessions/history/${sessionId}`,
        );
        const detail = sessions.detailPane;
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
