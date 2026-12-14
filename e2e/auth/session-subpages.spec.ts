import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { cleanupE2ESession, generateE2ESessionName } from '../helpers/cleanup';
import { getNextWeekDateTimeLocal } from '../helpers/datetime';
import { ApplicationsPage } from '../pages/applications-page';
import { AvailabilityPage } from '../pages/availability-page';
import { SessionNewPage } from '../pages/session-new-page';
import { SessionsPage } from '../pages/sessions-page';

/**
 * セッションサブページの構造検証E2Eテスト（認証必須）
 *
 * beforeAllで1つのセッションを作成し、各サブページのテストで共有する。
 */

let sessionId: string;

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({
    storageState: 'e2e/.auth/user.json',
  });
  const page = await context.newPage();
  const sessionNewPage = new SessionNewPage(page);
  await sessionNewPage.goto();

  const name = generateE2ESessionName('subpages');
  await sessionNewPage.fillMinimum(
    name,
    'サブページ構造検証用テストセッション',
  );
  await sessionNewPage.submit();
  await page.waitForURL(/\/sessions\/(?!new$)[^/]+$/);

  sessionId = page.url().match(/\/sessions\/([^/]+)/)?.[1] ?? '';
  await page.close();
  await context.close();
});

test.afterAll(async () => {
  await cleanupE2ESession(sessionId);
});

test(
  '主催者が募集詳細のURLを直接開くとセッション詳細に移る',
  {
    tag: [
      '@case:session-recruitment-owner-redirect',
      '@variant:direct-detail',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const { detailPane, detailToc } = new SessionsPage(page);
    await page.goto(`/recruitments/${sessionId}`);
    await expect(page).toHaveURL(`/sessions/${sessionId}`);
    await expect(detailPane.getByRole('heading', { level: 1 })).toContainText(
      'subpages',
    );
    // 詳細の面が狭いときは、右の列の目次の代わりに目次ボタンを出す
    await expect(
      detailPane
        .getByRole('button', { name: '目次', exact: true })
        .or(detailToc),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: '一覧に戻る', exact: true }),
    ).toHaveAttribute('href', '/sessions');
  },
);

test.describe('未ログインの募集詳細', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test(
    '募集本文と申請カードが表示され、主催者向けの操作は表示されない',
    {
      tag: [
        '@case:redesign-auth-recruitment-guest-view',
        '@variant:anonymous',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const { detailPane, detailToc, recruitmentApplyHeading } =
        new SessionsPage(page);
      await page.goto(`/recruitments/${sessionId}`);
      await expect(page).toHaveURL(`/recruitments/${sessionId}`);
      await expect(detailPane.getByRole('heading', { level: 1 })).toContainText(
        'subpages',
      );
      for (const [label, heading] of [
        ['募集文', '募集文'],
        ['参加者', /^参加者\s+\d+\s*\/\s*\d+人$/],
        ['参加までの流れ', '参加までの流れ'],
      ] as const) {
        await expect(
          detailPane.getByRole('heading', {
            level: 2,
            name: heading,
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          detailToc.getByRole('link', { name: label, exact: true }),
        ).toBeVisible();
      }
      await expect(recruitmentApplyHeading).toBeVisible();
      await expect(page.getByRole('heading', { name: 'GMメモ' })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole('button', { name: '基本情報を編集' }),
      ).toHaveCount(0);
      await expect(page.getByRole('link', { name: '申請管理' })).toHaveCount(0);
    },
  );
});

test(
  '個人一覧から申請管理を経由して検索条件とカードのフォーカスへ戻る',
  {
    tag: [
      '@case:session-applications-list-return',
      '@variant:round-trip',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.goto('/sessions?upcomingSort=created_desc');
    const card = page.locator(`a[href^="/sessions/${sessionId}?"]`);
    await expect(card).toBeVisible();
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/sessions/${sessionId}\\?`));
    const tocButton = page.getByRole('button', { name: '目次', exact: true });
    const tocNavigation = page.getByRole('navigation', { name: '目次' });
    await expect(tocButton.or(tocNavigation)).toBeVisible();
    if (await tocButton.isVisible()) {
      await tocButton.click();
      const toc = page.getByRole('dialog', { name: '目次' });
      await expect(toc.getByRole('link', { name: '基本情報' })).toBeVisible();
      await toc.getByRole('button', { name: '目次を閉じる' }).click();
      await expect(toc).toBeHidden();
    }
    await page.getByRole('link', { name: '申請管理' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/sessions/${sessionId}/applications\\?`),
    );
    await new ApplicationsPage(page).backLink.click();
    await expect(page).toHaveURL(new RegExp(`/sessions/${sessionId}\\?`));
    await page.getByRole('link', { name: '一覧に戻る' }).click();
    await expect(page).toHaveURL(/\/sessions\?upcomingSort=created_desc$/);
    await expect(card).toBeVisible();
    await expect(card).toBeFocused();
  },
);

test.describe('申請管理ページ', () => {
  let applicationsPage: ApplicationsPage;

  test.beforeEach(async ({ page }) => {
    applicationsPage = new ApplicationsPage(page);
    await applicationsPage.goto(sessionId);
  });

  test(
    'ページタイトルが表示される',
    {
      tag: [
        '@case:legacy-session-applications-heading',
        '@variant:default',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await expect(page).toHaveURL(`/sessions/${sessionId}/applications`);
      await expect(applicationsPage.heading).toBeVisible();
      await expect(page).toHaveTitle('参加申請管理');
    },
  );

  test(
    '状態の絞り込みに3つの選択肢がある',
    {
      tag: [
        '@case:legacy-session-application-status',
        '@variant:visible-choices',
        '@binding:main',
      ],
    },
    async () => {
      const { statusGroup } = applicationsPage;
      await expect(statusGroup).toBeVisible();
      await expect(statusGroup.getByRole('radio')).toHaveCount(3);
      for (const label of ['すべて', '承認待ち', '承認済み'] as const) {
        await expect(applicationsPage.statusOption(label)).toBeAttached();
        await expect(
          statusGroup.getByText(label, { exact: true }),
        ).toBeVisible();
      }
    },
  );

  test(
    '絞り込みは初期状態で「承認待ち」',
    {
      tag: [
        '@case:redesign-auth-session-subpages',
        '@variant:default-filter',
        '@binding:main',
      ],
    },
    async () => {
      await expect(applicationsPage.statusOption('承認待ち')).toBeChecked();
    },
  );

  test(
    '絞り込みを切り替えると URL に反映される',
    {
      tag: [
        '@case:legacy-session-application-status',
        '@variant:switch-status',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const all = applicationsPage.statusOption('すべて');
      const pending = applicationsPage.statusOption('承認待ち');
      await applicationsPage.selectStatus('すべて');
      await expect(all).toBeChecked();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === `/sessions/${sessionId}/applications` &&
          url.searchParams.get('status') === 'all',
      );

      await applicationsPage.selectStatus('承認待ち');
      await expect(pending).toBeChecked();
      await expect(all).not.toBeChecked();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === `/sessions/${sessionId}/applications` &&
          !url.searchParams.has('status'),
      );
    },
  );

  test(
    'GM（セッション作成者）が承認済みの参加者として表示される',
    {
      tag: [
        '@case:redesign-auth-session-subpages',
        '@variant:gm-approved',
        '@binding:main',
      ],
    },
    async () => {
      // セッション作成者はGMとして自動的に参加者になり、承認済みに並ぶ
      await applicationsPage.selectStatus('承認済み');
      await expect(applicationsPage.statusOption('承認済み')).toBeChecked();
      const firstCard = applicationsPage.applicationCards.first();
      await expect(firstCard).toBeVisible();
      await expect(firstCard.getByText('承認済み')).toBeVisible();
    },
  );

  test(
    'a11y違反がない',
    {
      tag: [
        '@case:legacy-session-applications-heading',
        '@variant:accessibility',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const results = await new AxeBuilder({ page })
        .include('header')
        .include('main')
        .disableRules([
          'color-contrast',
          'heading-order',
          'landmark-unique',
          'landmark-main-is-top-level',
          'landmark-no-duplicate-main',
        ])
        .analyze();
      expect(results.violations).toEqual([]);
    },
  );
});

test.describe('スケジュール提出ページ', () => {
  // DB保存テストが並列実行で競合するためシリアル実行
  test.describe.configure({ mode: 'serial' });
  let availabilityPage: AvailabilityPage;

  test.beforeEach(async ({ page }) => {
    availabilityPage = new AvailabilityPage(page);
    await availabilityPage.goto(sessionId);
  });

  test(
    '作業面に見出しとセッション詳細への戻るリンクが表示される',
    {
      tag: [
        '@case:legacy-session-subpage-availability',
        '@variant:heading-back',
        '@binding:main',
      ],
    },
    async () => {
      await expect(availabilityPage.pageTitle).toBeVisible();
      await expect(availabilityPage.backLink).toHaveAttribute(
        'href',
        `/sessions/${sessionId}`,
      );
    },
  );

  test(
    '追加フォームが表示される',
    {
      tag: [
        '@case:legacy-session-subpage-availability',
        '@variant:add-fields',
        '@binding:main',
      ],
    },
    async () => {
      await expect(availabilityPage.startInput).toBeVisible();
      await expect(availabilityPage.endInput).toBeVisible();
      await expect(availabilityPage.addButton).toBeVisible();
    },
  );

  test(
    '空状態メッセージが表示される',
    {
      tag: [
        '@case:legacy-session-subpage-availability',
        '@variant:empty',
        '@binding:main',
      ],
    },
    async () => {
      await expect(availabilityPage.emptyScheduleMessage).toBeVisible();
    },
  );

  test(
    '時間帯を追加すると件数が更新される',
    {
      tag: [
        '@case:legacy-session-subpage-availability',
        '@variant:added-count',
        '@binding:main',
      ],
    },
    async () => {
      const start = getNextWeekDateTimeLocal(0, 14, 0);
      const end = getNextWeekDateTimeLocal(0, 16, 0);
      await availabilityPage.addTimeBlock(start, end);
      await expect(availabilityPage.scheduleCountText).toBeVisible();
    },
  );

  test(
    '保存すると成功メッセージが表示される',
    {
      tag: [
        '@case:legacy-session-subpage-availability',
        '@variant:save-notice',
        '@binding:main',
      ],
    },
    async () => {
      const start = getNextWeekDateTimeLocal(0, 14, 0);
      const end = getNextWeekDateTimeLocal(0, 16, 0);
      await availabilityPage.addTimeBlock(start, end);
      await availabilityPage.save();
      await expect(availabilityPage.successMessage).toBeVisible();
    },
  );

  test(
    '保存後リロードするとスケジュールが表示されている',
    {
      tag: [
        '@case:legacy-session-subpage-availability',
        '@variant:reload',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      // シリアル実行の前のテストでスケジュールが保存済み
      // ページ遷移直後にスケジュールが表示されていることを確認
      await expect(availabilityPage.scheduleCountText).toBeVisible();

      // リロード後も維持されていることを確認
      await page.reload();
      await expect(availabilityPage.scheduleCountText).toBeVisible();
    },
  );

  test(
    'a11y違反がない',
    {
      tag: [
        '@case:legacy-session-subpage-availability',
        '@variant:accessibility',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const results = await new AxeBuilder({ page })
        .include('header')
        .include('main')
        .disableRules([
          'color-contrast',
          'heading-order',
          'landmark-unique',
          'landmark-main-is-top-level',
          'landmark-no-duplicate-main',
        ])
        .analyze();
      expect(results.violations).toEqual([]);
    },
  );
});

test.describe('日程確定ページ', () => {
  test(
    'RECRUITINGフェーズでアクセスするとリダイレクトされる',
    {
      tag: [
        '@case:redesign-auth-session-subpages',
        '@variant:confirm-redirect',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto(`/sessions/${sessionId}/schedule/confirm`);
      await expect(page).toHaveURL(`/sessions/${sessionId}`);
    },
  );
});
