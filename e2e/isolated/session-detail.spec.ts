import { ulid } from 'ulid';

import { fixtureUserName } from '../fixtures/fixtureUserName';
import { expect, applicationTest as test } from '../fixtures/test';
import { ApplicationsPage } from '../pages/applications-page';
import { SessionDetailPage } from '../pages/session-detail-page';

test(
  '基本情報と GMメモは、保存して再読み込みしても変えた値のまま',
  {
    tag: [
      '@case:session-detail-edits-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const page = await (await asActor('creator-only')).newPage();
    const detail = new SessionDetailPage(page);
    const name = `保存した名前 ${sessionId}`;
    await detail.goto(sessionId);
    await expect(detail.pageTitle).not.toHaveText(name);

    await detail.editButton.click();
    const form = detail.basicInfoSection;
    await form.getByRole('textbox', { name: /セッション名/ }).fill(name);
    await form.getByRole('textbox', { name: /募集文/ }).fill('保存した募集文');
    await form.getByRole('spinbutton', { name: '参加上限の人数' }).fill('7');
    await form.getByText('初心者歓迎', { exact: true }).click();
    await form.getByText('フォロワーのみ', { exact: true }).click();
    await detail.saveSection(form);

    await detail.gmNotesSection
      .getByRole('button', { name: 'GMメモを編集', exact: true })
      .click();
    await detail.gmNotesSection
      .getByRole('textbox', { name: 'GMメモ', exact: true })
      .fill('保存したGMメモ');
    await detail.saveSection(detail.gmNotesSection);

    await page.reload();
    await expect(detail.pageTitle).toHaveText(name);
    await expect(
      detail.descriptionSection.getByText('保存した募集文', { exact: true }),
    ).toBeVisible();
    await expect(
      detail.basicInfoSection.getByText('7人（PL）', { exact: true }),
    ).toBeVisible();
    await expect(
      detail.basicInfoSection.getByText('フォロワーのみ', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('初心者歓迎', { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await expect(
      detail.gmNotesSection.getByText('保存したGMメモ', { exact: true }),
    ).toBeVisible();
  },
);

test(
  'リンクの追加・変更・削除は、参加者が開いた詳細に反映される',
  {
    tag: [
      '@case:session-detail-links-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const creatorPage = await (await asActor('creator-only')).newPage();
    const playerPage = await (await asActor('confirmed-player')).newPage();
    const creator = new SessionDetailPage(creatorPage);
    const player = new SessionDetailPage(playerPage);
    const playerLinks = player.toolsSection.getByRole('link');
    await creator.goto(sessionId);
    await player.goto(sessionId);
    await expect(playerLinks).toHaveCount(0);

    await creator.toolsSection
      .getByRole('button', { name: 'リンクを追加', exact: true })
      .click();
    const add = creatorPage.getByRole('dialog', {
      name: 'リンクを追加',
      exact: true,
    });
    await add
      .getByRole('textbox', { name: /URL/ })
      .fill('https://example.com/first');
    await add.getByRole('textbox', { name: /ラベル/ }).fill('最初の部屋');
    await add.getByRole('button', { name: '追加', exact: true }).click();
    await expect(add).toBeHidden();
    await player.goto(sessionId);
    await expect(playerLinks).toHaveCount(1);
    await expect(playerLinks).toContainText('最初の部屋');
    await expect(playerLinks).toHaveAttribute(
      'href',
      'https://example.com/first',
    );

    await creator.toolsSection
      .getByRole('button', { name: '最初の部屋を編集', exact: true })
      .click();
    const edit = creatorPage.getByRole('dialog', {
      name: 'リンクを編集',
      exact: true,
    });
    await edit
      .getByRole('textbox', { name: /URL/ })
      .fill('https://example.com/second');
    await edit.getByRole('textbox', { name: /ラベル/ }).fill('次の部屋');
    await edit.getByRole('button', { name: '更新', exact: true }).click();
    await expect(edit).toBeHidden();
    await player.goto(sessionId);
    await expect(playerLinks).toHaveCount(1);
    await expect(playerLinks).toContainText('次の部屋');
    await expect(playerLinks).toHaveAttribute(
      'href',
      'https://example.com/second',
    );

    await creator.toolsSection
      .getByRole('button', { name: '次の部屋を削除', exact: true })
      .click();
    const remove = creatorPage.getByRole('alertdialog', {
      name: '「次の部屋」を削除しますか？',
      exact: true,
    });
    await remove.getByRole('button', { name: '削除する', exact: true }).click();
    await expect(remove).toBeHidden();
    await player.goto(sessionId);
    await expect(player.toolsSection).toBeVisible();
    await expect(playerLinks).toHaveCount(0);
  },
);

test(
  '参加者が保存したキャラシの URL は、主催者が開いた詳細のカードにリンクで出る',
  {
    tag: [
      '@case:session-detail-sheet-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const url = `https://example.com/sheet/${sessionId}`;
    const playerPage = await (await asActor('confirmed-player')).newPage();
    const creatorPage = await (await asActor('creator-only')).newPage();
    const player = new SessionDetailPage(playerPage);
    const creator = new SessionDetailPage(creatorPage);
    await player.goto(sessionId);
    await player.participantsSection
      .getByRole('button', { name: '登録', exact: true })
      .click();
    await player.participantsSection
      .getByRole('textbox', { name: 'キャラクターシートURL', exact: true })
      .fill(url);
    await player.saveSection(player.participantsSection);

    await creator.goto(sessionId);
    const card = creator.participantsSection.getByRole('listitem').filter({
      has: creatorPage.getByText('E2E confirmed-player', { exact: true }),
    });
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('link', { name: /キャラシ/ })).toHaveAttribute(
      'href',
      url,
    );
  },
);

test(
  '募集の締め切りは、再読み込みしても準備中のままで、ほかの利用者は申請できない',
  {
    tag: [
      '@case:session-detail-close-recruiting-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const creatorPage = await (await asActor('creator-only')).newPage();
    const otherPage = await (await asActor('applicant')).newPage();
    const creator = new SessionDetailPage(creatorPage);
    const other = new SessionDetailPage(otherPage);
    const currentPhase = creator.phaseSection.locator('[aria-current="step"]');
    await creator.goto(sessionId);
    await other.goto(sessionId);
    await expect(currentPhase).toContainText('募集中');
    await expect(other.participateButton).toBeVisible();

    await creator.closeRecruiting();

    await creatorPage.reload();
    await expect(currentPhase).toContainText('準備中');
    await other.goto(sessionId);
    await expect(
      otherPage.getByRole('button', { name: '参加申請', exact: true }),
    ).toHaveCount(0);
  },
);

test(
  '募集を再開すると、参加していない利用者がまた参加を申請できる',
  {
    tag: [
      '@case:session-detail-reopen-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const creatorPage = await (await asActor('creator-only')).newPage();
    const creator = new SessionDetailPage(creatorPage);
    const other = new SessionDetailPage(
      await (await asActor('applicant')).newPage(),
    );
    const currentPhase = creator.phaseSection.locator('[aria-current="step"]');
    await creator.goto(sessionId);
    await creator.closeRecruiting();
    await expect(currentPhase).toContainText('準備中');
    await other.goto(sessionId);
    await expect(other.participateButton).toHaveCount(0);

    await creator.reopenRecruiting();
    await expect(currentPhase).toContainText('募集中');

    await creatorPage.reload();
    await expect(currentPhase).toContainText('募集中');
    await other.goto(sessionId);
    await expect(other.participateButton).toBeVisible();
  },
);

test(
  '存在しないセッションの詳細を開くと、見つからないことを示すページが出る',
  {
    tag: ['@case:session-detail-not-found', '@variant:detail', '@binding:main'],
  },
  async ({ applicationFixture, asActor }) => {
    const page = await (await asActor('applicant')).newPage();
    const detail = new SessionDetailPage(page);
    // 同じ人が、あるセッションは開けることを先に確かめる
    await detail.goto(applicationFixture.sessionId);

    await page.goto(`/sessions/${ulid()}`);
    await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
    await expect(detail.basicInfoSection).toHaveCount(0);
  },
);

test(
  '観戦の申請は主催者の承認待ちに出て、承認すると、申請者が開いた詳細の参加者に出る',
  {
    tag: [
      '@case:session-detail-approve-persist',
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
    const message = `観戦したいです ${sessionId}`;
    const applicantPage = await (await asActor('applicant')).newPage();
    const creatorPage = await (await asActor('creator-only')).newPage();
    const applicant = new SessionDetailPage(applicantPage);
    const applications = new ApplicationsPage(creatorPage);
    const ownCard = applicant.participantsSection.getByRole('listitem').filter({
      has: applicantPage.getByText('E2E applicant', { exact: true }),
    });
    await applicant.goto(sessionId);
    await expect(applicant.participantsSection).toBeVisible();
    await expect(ownCard).toHaveCount(0);

    await applicant.participateButton.click();
    const dialog = applicant.participationDialog;
    await dialog.getByText('観戦者として参加', { exact: true }).click();
    await dialog.getByLabel('一言メッセージ').fill(message);
    // 途中で失敗しても、申請者の行を後始末できるように先に予約する。
    await fixtureJournal.reserve(participant);
    await dialog.getByRole('button', { name: '申請を送る' }).click();
    await expect(dialog).toBeHidden();

    await applications.goto(sessionId);
    await expect(applications.statusOption('承認待ち')).toBeChecked();
    const card = creatorPage.getByRole('article', {
      name: 'E2E applicantさんの申請',
      exact: true,
    });
    await expect(card.getByText('観戦', { exact: true })).toBeVisible();
    await expect(card.getByText(message, { exact: true })).toBeVisible();
    await fixtureJournal.record(participant);
    await card
      .getByRole('button', {
        name: 'E2E applicantの申請を承認する',
        exact: true,
      })
      .click();
    await expect(
      creatorPage.getByText('E2E applicantさんの申請を承認しました', {
        exact: true,
      }),
    ).toBeVisible();

    await applicant.goto(sessionId);
    await expect(ownCard).toHaveCount(1);
    await expect(ownCard).toBeVisible();
  },
);

test(
  '辞退した参加者は、主催者が開いた詳細の参加者に出ない',
  {
    tag: [
      '@case:session-detail-withdraw-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const playerPage = await (await asActor('confirmed-player')).newPage();
    const creatorPage = await (await asActor('creator-only')).newPage();
    const player = new SessionDetailPage(playerPage);
    const creator = new SessionDetailPage(creatorPage);
    const card = creator.participantsSection.getByRole('listitem').filter({
      has: creatorPage.getByText('E2E confirmed-player', { exact: true }),
    });
    await creator.goto(sessionId);
    await expect(card).toHaveCount(1);

    await player.goto(sessionId);
    await playerPage
      .getByRole('button', { name: '辞退する', exact: true })
      .click();
    const dialog = player.withdrawDialog;
    await dialog
      .getByRole('textbox', { name: /辞退の理由/ })
      .fill('都合が悪くなったため');
    await dialog.getByRole('button', { name: '辞退する', exact: true }).click();
    await expect(dialog).toBeHidden();

    await creator.goto(sessionId);
    await expect(creator.participantsSection).toBeVisible();
    await expect(
      creator.participantsSection.getByRole('listitem').first(),
    ).toBeVisible();
    await expect(card).toHaveCount(0);
  },
);

test(
  '主催者が外した参加者は、再読み込みしても参加者に出ない',
  {
    tag: [
      '@case:session-detail-remove-persist',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const page = await (await asActor('creator-only')).newPage();
    const creator = new SessionDetailPage(page);
    const card = creator.participantCard('E2E confirmed-player');
    await creator.goto(sessionId);
    await expect(card).toHaveCount(1);

    await creator.removeParticipant(
      'E2E confirmed-player',
      '連絡が取れなかったため',
    );
    await expect(
      page.getByText('E2E confirmed-playerさんを参加者から外しました', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(card).toHaveCount(0);

    await creator.goto(sessionId);
    await expect(
      creator.participantsSection.getByRole('listitem').first(),
    ).toBeVisible();
    await expect(card).toHaveCount(0);
  },
);

test(
  '主催者が追加した利用者は、本人が開いた詳細で確定した参加者として出る',
  {
    tag: [
      '@case:session-detail-add-persist',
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
    const page = await (await asActor('creator-only')).newPage();
    const creator = new SessionDetailPage(page);
    const applicant = new SessionDetailPage(
      await (await asActor('applicant')).newPage(),
    );
    const ownCard = applicant.participantCard('E2E applicant');
    await applicant.goto(sessionId);
    await expect(applicant.participantCard('E2E confirmed-player')).toHaveCount(
      1,
    );
    await expect(ownCard).toHaveCount(0);

    await creator.goto(sessionId);
    // 途中で失敗しても、追加した行を後始末できるように先に予約する。
    await fixtureJournal.reserve(participant);
    await creator.addPlayer(fixtureUserName(applicantId));
    await expect(
      page.getByText('E2E applicantさんを参加者に追加しました', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(creator.participantCard('E2E applicant')).toHaveCount(1);
    await fixtureJournal.record(participant);

    await applicant.goto(sessionId);
    await expect(ownCard).toHaveCount(1);
    await expect(applicant.participateButton).toHaveCount(0);
  },
);
