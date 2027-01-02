import { expect, applicationTest as test } from '../fixtures/test';
import { ApplicationsPage } from '../pages/applications-page';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SessionsPage } from '../pages/sessions-page';
import { DESKTOP_ONLY_TAG } from '../projectTags';

test(
  '参加申請と取り消しが申請者と主催者の再読み込みに反映される',
  {
    tag: [
      '@case:session-application-round-trip',
      '@variant:applicant',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, fixtureJournal, asActor }) => {
    const { sessionId, applicantId } = applicationFixture;
    const participant = {
      kind: 'session_participants',
      sessionId,
      userId: applicantId,
    } as const;
    const message = `参加申請の往復 ${sessionId}`;
    const applicantPage = await (await asActor('applicant')).newPage();
    const creatorPage = await (await asActor('creator-only')).newPage();
    const applicant = new SessionDetailPage(applicantPage);
    const creator = new SessionDetailPage(creatorPage);
    const request = applicant.participateButton;
    const applicantCard = creatorPage.getByRole('article').filter({
      has: creatorPage.getByText('E2E applicant', { exact: true }),
    });
    const confirmedCard = creatorPage.getByRole('article').filter({
      has: creatorPage.getByText('E2E confirmed-player', { exact: true }),
    });

    await applicant.goto(sessionId);
    await creator.goto(sessionId);
    await creator.clickApplicationsLink();
    await expect(
      creatorPage.getByRole('heading', { name: '参加申請', exact: true }),
    ).toBeVisible();
    const statusFilter = creatorPage.getByRole('radiogroup', {
      name: '状態',
      exact: true,
    });
    await statusFilter.getByText('すべて', { exact: true }).click();
    await expect(
      statusFilter.getByRole('radio', { name: /^すべて\s*\d+件$/ }),
    ).toBeChecked();
    await expect(creatorPage).toHaveURL(/[?&]status=all(?:&|$)/);
    await expect(confirmedCard).toBeVisible();
    await expect(applicantCard).toHaveCount(0);

    await request.click();
    const applyDialog = applicantPage.getByRole('dialog', {
      name: 'セッションに参加申請',
      exact: true,
    });
    await expect(
      applyDialog.getByRole('radio', { name: /^プレイヤーとして参加/ }),
    ).toBeChecked();
    await applyDialog.getByLabel('一言メッセージ').fill(message);
    // UI操作が途中で失敗しても、申請者の所有行をcleanupできるよう先に予約する。
    await fixtureJournal.reserve(participant);
    await applyDialog.getByRole('button', { name: '申請を送る' }).click();
    await expect(applyDialog).toBeHidden();

    await applicantPage.reload();
    await expect(request).toHaveCount(0);
    await creatorPage.reload();
    await expect(applicantCard).toHaveCount(1);
    await expect(
      applicantCard.getByText(message, { exact: true }),
    ).toBeVisible();
    await expect(
      applicantCard.getByRole('button', {
        name: 'E2E applicantの申請を承認する',
        exact: true,
      }),
    ).toBeVisible();
    const cancelAction = applicantPage
      .getByRole('region', { name: '承認待ち', exact: true })
      .getByRole('button', { name: '申請取り消し', exact: true });
    await expect(cancelAction).toBeVisible();
    await fixtureJournal.record(participant);

    await cancelAction.click();
    const cancelDialog = applicantPage.getByRole('alertdialog', {
      name: '参加申請を取り消しますか？',
      exact: true,
    });
    await cancelDialog.getByRole('button', { name: '申請を取り消す' }).click();
    await expect(cancelDialog).toBeHidden();

    await applicantPage.reload();
    await expect(request).toBeVisible();
    await creatorPage.reload();
    await expect(confirmedCard).toBeVisible();
    await expect(applicantCard).toHaveCount(0);
    await fixtureJournal.removed(participant);
  },
);

test(
  '募集詳細で枠とメッセージを選んで申請し、確認してから取り消す',
  {
    tag: [
      '@case:recruitment-application-round-trip',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, fixtureJournal, asActor }) => {
    const { sessionId, applicantId } = applicationFixture;
    const participant = {
      kind: 'session_participants',
      sessionId,
      userId: applicantId,
    } as const;
    const message = `募集からの申請 ${sessionId}`;
    const page = await (await asActor('applicant')).newPage();
    const managerPage = await (await asActor('creator-only')).newPage();
    const recruitment = new SessionsPage(page);
    const applications = new ApplicationsPage(managerPage);
    const applicationCard = applications.applicationCards.filter({
      hasText: message,
    });
    const detail = recruitment.detailPane;
    const dialog = recruitment.cancelApplicationDialog;

    await recruitment.gotoRecruitment(sessionId);
    await detail.getByText('観戦者', { exact: true }).click();
    await expect(
      detail.getByRole('radio', { name: '観戦者', exact: true }),
    ).toBeChecked();
    await detail
      .getByRole('textbox', { name: /^GMへのメッセージ/ })
      .fill(message);
    // UI操作が途中で失敗しても、申請者の所有行をcleanupできるよう先に予約する。
    await fixtureJournal.reserve(participant);
    await detail
      .getByRole('button', { name: '観戦者として申請する', exact: true })
      .click();
    await expect(recruitment.recruitmentPendingHeading).toBeVisible();
    await expect(recruitment.cancelApplicationButton).toBeEnabled();
    await fixtureJournal.record(participant);

    await page.reload();
    await expect(recruitment.recruitmentPendingHeading).toBeVisible();
    await expect(recruitment.recruitmentApplyHeading).toHaveCount(0);
    await applications.goto(sessionId);
    await expect(applicationCard).toHaveCount(1);
    await expect(applicationCard).toContainText('観戦');

    // 確認は「戻る」と Esc のどちらでも閉じられ、申請は残る
    await recruitment.cancelApplicationButton.click();
    await dialog.getByRole('button', { name: '戻る', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await recruitment.cancelApplicationButton.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(recruitment.recruitmentPendingHeading).toBeVisible();

    await recruitment.cancelApplication();
    await expect(recruitment.recruitmentApplyHeading).toBeVisible();
    await page.reload();
    await expect(recruitment.recruitmentApplyHeading).toBeVisible();
    await managerPage.reload();
    await expect(applications.heading).toBeVisible();
    await expect(applicationCard).toHaveCount(0);
    await fixtureJournal.removed(participant);
  },
);

// 開発ビルドは Server Action の Error の文言も画面に送るので、本番ビルドでだけ確かめられる
test(
  'ログインが切れてから参加申請を送ると、ログインの案内が開いて申請は作られず、ログインし直すと入力が戻る',
  {
    tag: [
      '@case:session-application-signed-out',
      '@variant:signed-out',
      '@binding:main',
      DESKTOP_ONLY_TAG,
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const context = await asActor('applicant');
    const page = await context.newPage();
    const applicant = new SessionDetailPage(page);
    await applicant.goto(sessionId);
    await applicant.participateButton.click();
    const dialog = page.getByRole('dialog', {
      name: 'セッションに参加申請',
      exact: true,
    });
    await expect(dialog).toBeVisible();

    const message = dialog.getByRole('textbox', { name: /一言メッセージ/ });
    await message.fill('初参加です');

    const cookies = await context.cookies();
    await context.clearCookies();
    await dialog.getByRole('button', { name: '申請を送る' }).click();

    await expect(
      page
        .getByRole('dialog', { name: 'ログイン / 新規登録', exact: true })
        .getByText(/参加を申請できませんでした/),
    ).toBeVisible();
    // ログインの画面には進まず、ログインし直して戻ってきた状態を作る
    await context.addCookies(cookies);
    await page.reload();
    await expect(
      page.getByText('ログインの前に入力していた内容を戻しました'),
    ).toBeVisible();
    await expect(message).toHaveValue('初参加です');
    await dialog.getByRole('button', { name: 'キャンセル' }).click();
    await expect(dialog).toBeHidden();
    await expect(applicant.participateButton).toBeVisible();
  },
);
