import AxeBuilder from '@axe-core/playwright';
import { devices, expect, test } from '@playwright/test';

import { ScenarioDetailPage } from './pages/scenario-detail-page';
import { ScenariosPage } from './pages/scenarios-page';

/**
 * 全公開ページのスモークテスト
 * 各ページが正常にレンダリングされ、主要要素が表示されることを確認する
 */
test.describe('スモークテスト', () => {
  test(
    'ランディングページが表示される',
    { tag: ['@case:app-smoke', '@variant:landing', '@binding:main'] },
    async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveTitle(/シナプレ管理くん/);
    },
  );

  test(
    'サービスについてのページに権利表記を表示する',
    { tag: ['@case:app-smoke', '@variant:about-rights', '@binding:main'] },
    async ({ page }) => {
      // 上部ナビは PC 幅で表示される。
      await page.setViewportSize(devices['Desktop Chrome'].viewport);
      await page.goto('/');
      await page
        .getByRole('navigation', { name: 'サイト内' })
        .getByRole('link', { name: 'サービスについて' })
        .click();
      await expect(page).toHaveURL(/\/about$/);
      await expect(
        page.getByRole('heading', { name: '権利表記' }),
      ).toBeVisible();
      await expect(page.getByText(/© 2026.*シナプレ管理くん/)).toBeVisible();
      await expect(page.locator('footer')).toHaveCount(0);
      const features = page.getByRole('region', { name: 'できること' });
      for (const [name, href] of [
        ['シナリオを探す', '/scenarios'],
        ['セッションを募集する', '/recruitments'],
        ['日程を合わせる', '/sessions'],
        ['遊んだ記録を残す', '/sessions/history'],
      ] as const)
        await expect(features.getByRole('link', { name })).toHaveAttribute(
          'href',
          href,
        );
    },
  );

  test(
    'シナリオ一覧ページが表示される',
    { tag: ['@case:app-smoke', '@variant:scenario-list', '@binding:main'] },
    async ({ page }) => {
      await page.goto('/scenarios');
      await expect(page).toHaveTitle(/シナリオ検索/);
    },
  );
});

test.describe('アクセシビリティ', () => {
  // color-contrast: primary.500(#10B981)と白のコントラスト比が2.53:1でWCAG AA不適合
  // デザイン上の意図的な選択のため、カラーコントラストは除外して他の違反を検証
  const disabledRules = ['color-contrast'];

  const scanScreen = async (page: import('@playwright/test').Page) => {
    // 中身が出る前の、空の画面を調べない
    await expect(
      page.getByRole('main').getByRole('heading').first(),
    ).toBeVisible();
    return new AxeBuilder({ page })
      .include('header')
      .include('main')
      .disableRules(disabledRules)
      .analyze();
  };

  test(
    'ランディングページにa11y違反がない',
    { tag: ['@case:app-smoke', '@variant:a11y-landing', '@binding:main'] },
    async ({ page }) => {
      await page.goto('/');
      const results = await scanScreen(page);
      expect(results.violations).toEqual([]);
    },
  );

  test(
    'シナリオ一覧ページにa11y違反がない',
    {
      tag: ['@case:app-smoke', '@variant:a11y-scenario-list', '@binding:main'],
    },
    async ({ page }) => {
      await page.goto('/scenarios');
      const results = await scanScreen(page);
      expect(results.violations).toEqual([]);
    },
  );

  test(
    'セッション一覧ページにa11y違反がない',
    { tag: ['@case:app-smoke', '@variant:a11y-session-list', '@binding:main'] },
    async ({ page }) => {
      await page.goto('/sessions');
      const results = await scanScreen(page);
      expect(results.violations).toEqual([]);
    },
  );

  test(
    'シナリオ詳細ページにa11y違反がない',
    {
      tag: [
        '@case:app-smoke',
        '@variant:a11y-scenario-detail',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      // シナリオ一覧から最初のカードをクリックして詳細に遷移
      const scenariosPage = new ScenariosPage(page);
      await scenariosPage.goto();
      await scenariosPage.clickScenarioCard(0);
      await page.waitForURL(/\/scenarios\/01[A-Za-z0-9]{24}/);
      // 読み込み中のスケルトンではなく、表示し終えた詳細を検査する
      await expect(new ScenarioDetailPage(page).title).toBeVisible();
      const results = await scanScreen(page);
      expect(results.violations).toEqual([]);
    },
  );
});
