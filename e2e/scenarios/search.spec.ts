import { expect, test } from '@playwright/test';

import { ScenarioDetailPage } from '../pages/scenario-detail-page';
import { ScenariosPage } from '../pages/scenarios-page';

/**
 * シナリオ検索機能のE2Eテスト
 * 基本検索、URL同期、結果一覧の回帰を確認する。
 */
test.describe('シナリオ検索', () => {
  let scenariosPage: ScenariosPage;

  test.beforeEach(async ({ page }) => {
    scenariosPage = new ScenariosPage(page);
    await scenariosPage.goto();
  });

  test(
    'シナリオ一覧ページが表示される',
    {
      tag: [
        '@case:legacy-scenario-list-page',
        '@variant:list-page',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await expect(page).toHaveTitle(/シナリオ検索/);
    },
  );

  test(
    'シナリオカードの詳細リンクとお気に入りボタンが表示される',
    {
      tag: [
        '@case:legacy-scenario-card-display',
        '@variant:card-display',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const scenarioLink = scenariosPage.scenarioCards.first();
      await expect(scenarioLink).toBeVisible();
      const name = (await scenarioLink.innerText()).trim();
      const favorite = page
        .getByRole('button', { name: `「${name}」をお気に入り`, exact: true })
        .first();
      await expect(favorite).toBeVisible();
      const authPrompt = page.getByRole('dialog', {
        name: 'ログイン / 新規登録',
      });
      await expect(authPrompt).toHaveCount(0);

      // お気に入りはカードのリンクの外にあるので、押しても一覧に留まる
      await favorite.click();
      await expect(authPrompt).toBeVisible();
      await expect(page).toHaveURL((url) => url.pathname === '/scenarios');
    },
  );

  test(
    '検索結果の件数が表示される',
    {
      tag: [
        '@case:legacy-scenario-result-count',
        '@variant:result-count',
        '@binding:main',
      ],
    },
    async () => {
      await expect(scenariosPage.resultCount).toBeVisible();
    },
  );

  test(
    'シナリオ名で検索できる',
    {
      tag: [
        '@case:legacy-scenario-name-search',
        '@variant:default',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await expect(scenariosPage.searchInput).toBeVisible();
      // 一覧から実在する名前を選び、検索前の一覧には複数の項目があることを確認する。
      await expect(scenariosPage.scenarioCards.nth(1)).toBeVisible();
      const card = scenariosPage.scenarioCards.first();
      const searchKeyword = (await card.innerText()).trim();
      const scenarioId = await card.getAttribute('data-scenario-id');
      expect(searchKeyword).not.toBe('');
      expect(scenarioId).toMatch(/^01[0-9A-HJKMNP-TV-Z]{24}$/);

      const origin = new URL(page.url()).origin;
      const [response] = await Promise.all([
        page.waitForResponse((response) => {
          const url = new URL(response.url());
          return (
            url.origin === origin &&
            url.pathname === '/api/scenarios/search' &&
            response.request().method() === 'GET' &&
            url.searchParams.get('q') === searchKeyword &&
            url.searchParams.get('offset') === '0'
          );
        }),
        scenariosPage.search(searchKeyword),
      ]);
      expect(response.ok()).toBe(true);
      const searchResult: unknown = await response.json();
      expect(searchResult).toMatchObject({
        totalCount: 1,
        scenarios: [{ scenarioId, name: searchKeyword }],
      });
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/scenarios' &&
          url.searchParams.get('q') === searchKeyword,
      );

      // 検索前のカードが残っているだけなら、検索結果の件数が一致しない。
      await expect(scenariosPage.scenarioCards).toHaveCount(1);
      await expect(card).toBeVisible();
      await expect(card).toHaveText(searchKeyword);
      await expect(card).toHaveAttribute('data-scenario-id', scenarioId ?? '');
    },
  );

  test(
    '検索結果が0件の場合、空メッセージが表示される',
    {
      tag: [
        '@case:legacy-scenario-search-empty',
        '@variant:search-empty',
        '@binding:main',
      ],
    },
    async () => {
      await scenariosPage.search('存在しないシナリオ_E2E_12345');
      await expect(scenariosPage.emptyMessage).toBeVisible();
    },
  );

  test(
    'シナリオカードをクリックすると詳細ページに遷移する',
    {
      tag: [
        '@case:legacy-scenario-card-navigation',
        '@variant:card-navigation',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const card = scenariosPage.scenarioCards.nth(1);
      const name = (await card.innerText()).trim();
      const scenarioId = await card.getAttribute('data-scenario-id');
      await card.click();
      await expect(page).toHaveURL(
        (url) => url.pathname === `/scenarios/${scenarioId}`,
      );
      await expect(new ScenarioDetailPage(page).title).toHaveText(name);
    },
  );

  test(
    'ソートを変更するとURLに反映される',
    {
      tag: [
        '@case:legacy-scenario-sort-url',
        '@variant:sort-url',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await scenariosPage.selectSort('古い順');
      await expect(page).toHaveURL(/sort=oldest/);
    },
  );

  test(
    'もっと見るボタンで追加のシナリオが読み込まれる',
    {
      tag: [
        '@case:legacy-scenario-load-more',
        '@variant:load-more',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const pageSize = 20;
      await expect(scenariosPage.scenarioCards).toHaveCount(pageSize);
      await expect(scenariosPage.loadMoreButton).toBeVisible();
      // 読み込んだ20件ではなく、条件に一致する総件数を出す
      await expect(scenariosPage.resultCount).toHaveText('検索結果：21件');

      const origin = new URL(page.url()).origin;
      const [response] = await Promise.all([
        page.waitForResponse((response) => {
          const url = new URL(response.url());
          return (
            url.origin === origin &&
            url.pathname === '/api/scenarios/search' &&
            response.request().method() === 'GET' &&
            url.searchParams.get('limit') === String(pageSize) &&
            url.searchParams.get('offset') === String(pageSize)
          );
        }),
        scenariosPage.loadMoreButton.click(),
      ]);
      expect(response.ok()).toBe(true);
      const {
        scenarios,
        totalCount,
      }: import('@/app/(main)/scenarios/interface').SearchResult =
        await response.json();
      expect(scenarios.length).toBeGreaterThan(0);
      await expect(scenariosPage.scenarioCards).toHaveCount(
        pageSize + scenarios.length,
      );

      const { sharedSeedContextFromEnvironment } = await import(
        '../fixtures/sharedSeedContext'
      );
      if (sharedSeedContextFromEnvironment()) {
        expect(totalCount).toBe(21);
        expect(scenarios).toHaveLength(1);
        await expect(scenariosPage.scenarioCards).toHaveCount(21);
        await expect(scenariosPage.loadMoreButton).toBeHidden();
      }
    },
  );
});

test.describe('URLパラメータの復元', () => {
  test(
    'ソートパラメータが復元される',
    {
      tag: [
        '@case:legacy-scenario-sort-restore',
        '@variant:sort-restore',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const scenariosPage = new ScenariosPage(page);
      await scenariosPage.goto('?sort=oldest');
      await expect(scenariosPage.sortTrigger).toContainText('古い順');
    },
  );

  test(
    '検索キーワードが復元される',
    {
      tag: [
        '@case:redesign-scenario-search-restore',
        '@variant:keyword',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const scenariosPage = new ScenariosPage(page);
      await scenariosPage.goto('?q=テスト');
      await expect(scenariosPage.searchInput).toHaveValue('テスト ');
    },
  );
});
