import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { HomePage } from '../pages/home-page';

/**
 * ホームダッシュボードのE2Eテスト（認証必須）
 */
test.describe('ホームダッシュボード', () => {
  let homePage: HomePage;

  test.beforeEach(async ({ page }) => {
    homePage = new HomePage(page);
    await homePage.goto();
  });

  test('ページが表示される', async ({ page }) => {
    await expect(page).toHaveTitle(/ホーム/);
  });

  test('ウェルカムメッセージが表示される', async () => {
    await expect(homePage.welcomeMessage).toBeVisible();
  });

  test(
    '「予定されているセッション」セクションが表示される',
    {
      tag: [
        '@case:redesign-home-sections',
        '@variant:upcoming-sessions',
        '@binding:main',
      ],
    },
    async () => {
      await expect(homePage.upcomingSessionsHeading).toBeVisible();
    },
  );

  test(
    '「新着おすすめシナリオ」セクションが表示される',
    {
      tag: [
        '@case:redesign-home-sections',
        '@variant:new-scenarios',
        '@binding:main',
      ],
    },
    async () => {
      await expect(homePage.newScenariosHeading).toBeVisible();
    },
  );

  test(
    '「すべて見る」リンクがセッション一覧に遷移する',
    {
      tag: [
        '@case:redesign-home-sections',
        '@variant:see-all',
        '@binding:main',
      ],
    },
    async () => {
      // 「予定されているセッション」の「すべて見る」はセッション一覧への遷移
      const link = homePage.viewAllSessionsLink;
      await expect(link).toHaveAttribute('href', '/sessions');
    },
  );

  test(
    '「セッションを作成」と「シナリオを探す」の行き先が正しい',
    {
      tag: [
        '@case:redesign-home-sections',
        '@variant:quick-links',
        '@binding:main',
      ],
    },
    async () => {
      await expect(homePage.createSessionLink).toHaveAttribute(
        'href',
        '/sessions/new',
      );
      await expect(homePage.findScenariosLink).toHaveAttribute(
        'href',
        '/scenarios',
      );
    },
  );

  test(
    '「あなたの番」セクションが表示される',
    {
      tag: [
        '@case:redesign-home-sections',
        '@variant:your-turn',
        '@binding:main',
      ],
    },
    async () => {
      // 件数は E2E ユーザーの卓の状況で変わるので、セクションがあることだけを見る
      await expect(homePage.todoRegion).toBeVisible();
    },
  );

  test(
    'アクティビティをタブで絞り込める',
    {
      tag: [
        '@case:redesign-home-sections',
        '@variant:activity-tabs',
        '@binding:main',
      ],
    },
    async () => {
      const tabs = homePage.activityRegion.getByRole('tab');
      await expect(tabs).toHaveCount(3);

      const sessionTab = homePage.activityRegion.getByRole('tab', {
        name: 'セッション',
      });
      await sessionTab.click();
      await expect(sessionTab).toHaveAttribute('aria-selected', 'true');
      await expect(
        homePage.activityRegion.getByRole('tab', { name: 'すべて' }),
      ).toHaveAttribute('aria-selected', 'false');
    },
  );

  test('アクセシビリティ違反がない', async ({ page }) => {
    const results = await new AxeBuilder({ page })
      .include('header')
      .include('main')
      .disableRules(['color-contrast'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
