import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { SessionsPage } from '../pages/sessions-page';

/**
 * セッション認証済み機能のE2Eテスト
 */
test.describe('セッション認証済み機能', () => {
  let sessionsPage: SessionsPage;

  test.beforeEach(async ({ page }) => {
    sessionsPage = new SessionsPage(page);
    await sessionsPage.gotoPersonal('upcoming');
  });

  test(
    '個人セッション一覧に参加予定と日程調整が表示される',
    {
      tag: [
        '@case:redesign-auth-personal-sessions',
        '@variant:upcoming-and-scheduling',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const scheduled = page.getByRole('region', {
        name: '参加予定',
        exact: true,
      });
      await expect(
        scheduled.getByRole('heading', { name: '参加予定', level: 2 }),
      ).toBeVisible();
      await expect(
        scheduled.getByRole('button', { name: '参加予定', exact: true }),
      ).toHaveAttribute('aria-expanded', 'true');
      await expect(
        page
          .getByRole('region', { name: '日程調整・募集中', exact: true })
          .getByRole('heading', { name: '日程調整・募集中', level: 2 }),
      ).toBeVisible();
    },
  );

  test(
    '個人一覧に履歴への導線がある',
    {
      tag: [
        '@case:redesign-auth-personal-sessions',
        '@variant:history-link',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const historyLink = await sessionsPage.showHistoryLink();
      await expect(historyLink).toHaveCount(1);
      await expect(historyLink).toBeVisible();
      await expect(page.getByRole('tablist')).toHaveCount(0);
    },
  );

  test(
    '履歴へ移動して個人一覧に戻れる',
    {
      tag: [
        '@case:redesign-auth-personal-sessions',
        '@variant:history-round-trip',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await (await sessionsPage.showHistoryLink()).click();
      await expect(page).toHaveURL(/\/sessions\/history$/);
      await expect(
        page.getByRole('heading', { name: '過去のセッション', level: 1 }),
      ).toBeVisible();
      await (await sessionsPage.upcomingGroupLink('すべて')).click();
      await expect(page).toHaveURL(/\/sessions$/);
    },
  );

  test(
    '個人一覧のソートを変更するとURLに反映される',
    {
      tag: [
        '@case:legacy-session-upcoming-sort',
        '@variant:registration-date',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sort = page.getByRole('combobox', {
        name: '各グループ内の並び替え',
        exact: true,
      });
      await expect(sort).toBeVisible();
      await sort.click();
      await expect(
        page.getByRole('option', { name: '開催日順', exact: true }),
      ).toBeVisible();
      await page.getByRole('option', { name: '登録日順', exact: true }).click();
      await expect(sort).toContainText('登録日順');
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/sessions' &&
          url.searchParams.get('upcomingSort') === 'created_desc',
      );
    },
  );

  test(
    '旧履歴URLからフィルターを保持して履歴へ移行する',
    {
      tag: [
        '@case:redesign-auth-personal-sessions',
        '@variant:legacy-history-url',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto(
        '/sessions?tab=history&roles=player&statuses=completed&historySort=date_asc',
      );
      await expect(page).toHaveURL(/\/sessions\/history\?/);
      const query = new URL(page.url()).searchParams;
      expect(query.get('roles')).toBe('player');
      expect(query.get('statuses')).toBe('completed');
      expect(query.get('historySort')).toBe('date_asc');
      expect(query.has('tab')).toBe(false);
      await expect(
        page.getByRole('heading', { name: '過去のセッション', level: 1 }),
      ).toBeVisible();
    },
  );
});

// 作成画面の検査は個人セッション一覧へ移動せず開始する。
test.describe('セッション認証済み機能', () => {
  test(
    'セッション作成ページが表示される',
    {
      tag: ['@case:legacy-session-new-page', '@variant:title', '@binding:main'],
    },
    async ({ page }) => {
      await page.goto('/sessions/new');
      await page.waitForLoadState('domcontentloaded');
      await expect(page).toHaveURL('/sessions/new');
      await expect(page).toHaveTitle('新規セッション');
    },
  );

  test(
    'セッション作成に必須フィールドが存在する',
    {
      tag: [
        '@case:legacy-session-new-page',
        '@variant:required-fields',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/sessions/new');
      await page.waitForLoadState('domcontentloaded');
      const main = page.getByRole('main');
      const heading = main.getByRole('heading', { level: 1 });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveText('セッションを作成');
      await expect(
        main.getByRole('textbox', { name: 'セッション名', exact: true }),
      ).toBeVisible();
      await expect(
        main.getByRole('textbox', { name: '募集文', exact: true }),
      ).toBeVisible();
      await expect(
        main.getByRole('heading', {
          level: 2,
          name: /^(基本情報|シナリオ|参加者|日程と募集の設定)$/,
        }),
      ).toHaveText(['基本情報', 'シナリオ', '参加者', '日程と募集の設定']);
    },
  );

  test(
    'セッション作成ページのa11y違反がない',
    {
      tag: [
        '@case:legacy-session-new-page',
        '@variant:accessibility',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/sessions/new');
      await expect(
        page
          .getByRole('main')
          .getByRole('radiogroup', { name: 'あなたの参加種別', exact: true }),
      ).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('header')
        .include('main')
        .disableRules(['color-contrast'])
        .analyze();
      expect(results.violations).toEqual([]);
    },
  );
});
