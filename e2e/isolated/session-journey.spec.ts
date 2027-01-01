import { fixtureUserName } from '../fixtures/fixtureUserName';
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
import { ScenarioDetailPage } from '../pages/scenario-detail-page';
import { ScenariosPage } from '../pages/scenarios-page';
import { ScheduleConfirmPage } from '../pages/schedule-confirm-page';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionsPage } from '../pages/sessions-page';
import { SignupDialog } from '../pages/signup-dialog';
import { UserPage } from '../pages/user-page';

import type { Locator, Page } from '@playwright/test';

test.use({ timezoneId: 'Asia/Tokyo' });

/** 完了のダイアログか「振り返り」の節の、結果と振り返りの欄に書く。 */
const fillRecap = async (
  container: Locator,
  { result, body }: { result: string; body: string },
) => {
  await container
    .getByRole('textbox', { name: '結果', exact: true })
    .fill(result);
  await container
    .getByRole('textbox', { name: '振り返り', exact: true })
    .fill(body);
};

const recapRegion = (page: Page) =>
  page
    .getByRole('region', { name: '振り返り', exact: true })
    .filter({ visible: true });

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
    const recap = { result: '全員生還', body: `名場面 ${scenarioId}` };
    const editedRecap = { result: '1名ロスト', body: `続編へ ${scenarioId}` };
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
      await expect(
        gm.getByText('募集を締め切りました。準備フェーズに移行しました'),
      ).toBeVisible();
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

    await test.step('GMが結果と振り返りを書いて、セッションを完了にする', async () => {
      await gmDetail.clickCompleteButton();
      const dialog = gmDetail.completeSessionDialog;
      await fillRecap(dialog, recap);
      await dialog
        .getByRole('button', { name: '完了する', exact: true })
        .click();
      await expect(dialog.getByText('セッションが完了しました')).toBeVisible();
      await dialog.getByRole('button', { name: '閉じる', exact: true }).click();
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
        const written = recapRegion(page);
        await expect(
          written.getByText(recap.result, { exact: true }),
        ).toBeVisible();
        await expect(
          written.getByText(recap.body, { exact: true }),
        ).toBeVisible();
      });

    await test.step('GMが結果と振り返りを直すと、読み込み直しても残る', async () => {
      const section = recapRegion(gm);
      const editButton = section.getByRole('button', {
        name: '振り返りを編集',
        exact: true,
      });
      await editButton.click();
      await fillRecap(section, editedRecap);
      await section
        .getByRole('button', { name: '保存する', exact: true })
        .click();
      // 保存の返事を待つ間は、編集のボタンは出ない。
      await expect(editButton).toBeVisible();
      await gm.reload();
      await expect(
        section.getByText(editedRecap.result, { exact: true }),
      ).toBeVisible();
      await expect(
        section.getByText(editedRecap.body, { exact: true }),
      ).toBeVisible();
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
      await expect(
        gm.getByRole('main').getByText('中止', { exact: true }),
      ).toBeVisible();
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

test(
  '初めての人が登録し、シナリオを探してお気に入りに入れ、募集に申請する',
  {
    tag: [
      '@case:session-journey-newcomer',
      '@variant:newcomer',
      '@binding:main',
    ],
  },
  async ({ sessionJourneyFixture, asActor }) => {
    test.setTimeout(180_000);
    const { scenarioId, scenarioName, unregisterPlayer } =
      sessionJourneyFixture;
    const sessionName = `初めての卓 ${scenarioId}`;
    const nickname = 'はじめてのタロウ';
    const bio = '最近TRPGを始めました。';
    const message = `初めてですが参加したいです ${scenarioId}`;
    const gm = await (await asActor('creator-only')).newPage();
    const newcomer = await (await asActor('applicant')).newPage();
    const scenarios = new ScenariosPage(newcomer);
    const scenario = new ScenarioDetailPage(newcomer);
    const detail = new SessionDetailPage(newcomer);
    const session = { sessionId: '', sessionName };

    await test.step('GMが募集を出しておく', async () => {
      session.sessionId = await publishRecruitment(gm, {
        sessionName,
        scenario: { id: scenarioId, name: scenarioName },
      });
    });

    await test.step('初めてログインした人が、開いたダイアログで登録する', async () => {
      await unregisterPlayer();
      await newcomer.goto('/home');
      const signup = new SignupDialog(newcomer);
      await signup.fillBasic({
        userName: `new_${scenarioId.toLowerCase()}`,
        nickname,
      });
      await signup.fillDetails(bio);
      await expect(signup.completedMessage).toBeVisible();
      await signup.startButton.click();
      await expect(signup.dialog).toBeHidden();
    });

    await test.step('メニューからシナリオを探して開く', async () => {
      await scenarios.openFromMenu();
      await scenarios.search(scenarioName);
      await expect(scenarios.scenarioCards).toHaveCount(1);
      await scenarios.clickScenarioCard();
      await expect(scenario.title).toHaveText(scenarioName);
    });

    await test.step('お気に入りに入れると、一覧をお気に入りで絞り込める', async () => {
      // 付ける前は1件も出ないことを見て、絞り込みが効いていることを確かめる
      const favorites = await newcomer.context().newPage();
      const favoriteList = new ScenariosPage(favorites);
      await favoriteList.goto();
      await favoriteList.openFilters();
      await favoriteList.filters
        .getByText('お気に入り', { exact: true })
        .click();
      await favoriteList.closeFilters();
      await expect(favoriteList.emptyMessage).toBeVisible();

      await scenario.favoriteToggle.click();
      await expect(scenario.favoriteToggle).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(scenario.favoriteToggle).toHaveAttribute(
        'aria-busy',
        'false',
      );
      // 絞り込んだままの一覧を読み込み直すと、保存した1件だけが出る
      await favorites.reload();
      await expect(favoriteList.scenarioCards).toHaveCount(1);
      await expect(favoriteList.scenarioCards).toHaveAttribute(
        'data-scenario-id',
        scenarioId,
      );
      await favorites.close();
    });

    await test.step('シナリオの関連セッションを開いて申請する', async () => {
      await scenario.pane
        .getByRole('link', { name: new RegExp(sessionName) })
        .click();
      await expect(detail.pageTitle).toHaveText(sessionName);
      await detail.clickParticipateButton();
      await detail.participationDialog
        .getByRole('textbox', { name: /^一言メッセージ/ })
        .fill(message);
      await detail.participationDialog
        .getByRole('button', { name: '申請を送る', exact: true })
        .click();
      await expect(detail.participationDialog).toBeHidden();
      await expect(
        newcomer.getByRole('region', { name: '承認待ち', exact: true }),
      ).toBeVisible();
    });

    await test.step('GMに、登録した表示名とメッセージで申請が届く', async () => {
      await openApplications(gm, session.sessionId);
      const card = gm.getByRole('article', {
        name: `${nickname}さんの申請`,
        exact: true,
      });
      await expect(card).toContainText(message);
      await expect(new ApplicationsPage(gm).applicationCards).toHaveCount(1);
    });
  },
);

test(
  'URLを知っている人だけの募集は、一覧に出ずに URL から開いて申請でき、全体公開に変えると一覧に出る',
  {
    tag: [
      '@case:session-journey-link-only',
      '@variant:link-only',
      '@binding:main',
    ],
  },
  async ({ sessionJourneyFixture, asActor, actors, page: visitor }) => {
    test.setTimeout(180_000);
    const { scenarioId, scenarioName } = sessionJourneyFixture;
    const creatorId = actors['creator-only'].identity.appUserId;
    const sessionName = `身内の卓 ${scenarioId}`;
    const gmContext = await asActor('creator-only');
    await gmContext.grantPermissions(['clipboard-read', 'clipboard-write']);
    const gm = await gmContext.newPage();
    const pl = await (await asActor('applicant')).newPage();
    const gmDetail = new SessionDetailPage(gm);
    const visitorRecruitment = new SessionsPage(visitor);
    let sessionId = '';
    let url = '';

    /** 募集の一覧・シナリオの詳細・主催者のページに、この募集が出るか */
    const expectListed = async (page: Page, isListed: boolean) => {
      const recruitments = new SessionsPage(page);
      await recruitments.goto();
      await recruitments.search(sessionName);
      await expect(recruitments.resultCount).toHaveText(
        isListed ? '1件' : '0件',
      );
      const link = page.getByRole('link', { name: sessionName });
      const scenario = new ScenarioDetailPage(page);
      await scenario.goto(scenarioId);
      await expect(scenario.title).toHaveText(scenarioName);
      await expect(link).toHaveCount(isListed ? 1 : 0);
      await new UserPage(page).goto(fixtureUserName(creatorId));
      const hosted = page.getByRole('region', { name: /主催中の募集/ });
      if (isListed) await expect(hosted.getByRole('link')).toHaveCount(1);
      else
        await expect(
          hosted.getByText('主催中の募集はありません', { exact: true }),
        ).toBeVisible();
    };
    /** 未ログインの人が募集の URL を開いたときに、詳細に出る文 */
    const readAsVisitor = async () => {
      await visitor.goto(url);
      await expect(
        visitorRecruitment.detailPane.getByRole('heading', { level: 1 }),
      ).toHaveText(sessionName);
      return visitorRecruitment.detailPane.innerText();
    };

    await test.step('GMが「URLを知っている人だけ」で募集を出し、URL をコピーする', async () => {
      sessionId = await publishRecruitment(gm, {
        sessionName,
        scenario: { id: scenarioId, name: scenarioName },
        visibility: 'URLを知っている人だけ',
      });
      await expect(gmDetail.visibility).toHaveText('URLを知っている人だけ');
      await gmDetail.copyUrlButton.click();
      await expect(
        gmDetail.basicInfoSection.getByText('コピーしました', { exact: true }),
      ).toBeVisible();
      url = await gm.evaluate(() => navigator.clipboard.readText());
      expect(new URL(url).pathname).toBe(`/recruitments/${sessionId}`);
    });

    await test.step('関係者でない人には、どの一覧にも出ない', async () => {
      await expectListed(visitor, false);
      await expectListed(pl, false);
    });

    await test.step('GMがアプリの中でPLに招待を送り、開き直すと「招待済み」になっている', async () => {
      const userName = fixtureUserName(actors.applicant.identity.appUserId);
      const { dialog, search, candidates } = await gmDetail.openInvite();
      await search.fill(userName);
      await dialog.getByText(`@${userName}`, { exact: true }).click();
      await dialog
        .getByRole('button', { name: '1人に送る', exact: true })
        .click();
      await expect(dialog).toBeHidden();
      await expect(
        gm.getByText('1人に招待を送りました', { exact: true }),
      ).toBeVisible();

      await gmDetail.goto(sessionId);
      await gmDetail.openInvite();
      await search.fill(userName);
      await expect(candidates).toHaveAccessibleName(/招待済み/);
      await expect(candidates).toBeDisabled();
    });

    await test.step('PLが招待の通知から募集を開き、参加を申請する', async () => {
      const notifications = new NotificationsPage(pl);
      await notifications.goto();
      await notifications.rows
        .filter({
          hasText: `E2E creator-onlyさんから「${sessionName}」に招待されました`,
        })
        .getByRole('link')
        .click();
      await expect(pl).toHaveURL(new URL(url).pathname);
      const recruitments = new SessionsPage(pl);
      await expect(recruitments.recruitmentApplyHeading).toBeVisible();
      await recruitments.applyAsPlayer('招待を受け取りました');
    });

    /** GMが基本情報の編集で公開範囲を変え、再読み込みしても残っていることを確かめる */
    const changeVisibility = async (label: string) => {
      await gmDetail.goto(sessionId);
      await gmDetail.editButton.click();
      const form = gmDetail.basicInfoSection;
      await form.getByText(label, { exact: true }).click();
      await gmDetail.saveSection(form);
      await gm.reload();
      await expect(gmDetail.visibility).toHaveText(label);
    };

    let publicText = '';
    await test.step('GMが全体公開に変えると、どの一覧にも出る', async () => {
      await changeVisibility('全体公開');
      await expectListed(visitor, true);
      publicText = await readAsVisitor();
    });

    await test.step('「URLを知っている人だけ」に戻すと、一覧から消え、URL からは全体公開と同じ内容で開ける', async () => {
      await changeVisibility('URLを知っている人だけ');
      await expectListed(visitor, false);
      expect(await readAsVisitor()).toBe(publicText);
    });
  },
);
