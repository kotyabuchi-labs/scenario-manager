import { expect, test } from '@playwright/test';

import { ScenariosPage } from '../pages/scenarios-page';

import type { SearchResult } from '@/app/(main)/scenarios/interface';

/**
 * シナリオの検索条件を実画面で確認する。
 * PC は左の常設パネル、狭い幅は「絞り込み」ボタンで開くシート。どちらも操作した時点で反映する。
 */
test.describe('シナリオの検索条件', () => {
  let scenariosPage: ScenariosPage;

  test.beforeEach(async ({ page }) => {
    scenariosPage = new ScenariosPage(page);
    await scenariosPage.goto();
  });

  test(
    'フリーワード検索を表示し、独立した送信ボタンなしでEnter検索できる',
    {
      tag: [
        '@case:scenario-filter-search-entry',
        '@variant:keyboard-submit',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const search = scenariosPage.listPane.getByRole('search', {
        name: 'シナリオ検索',
        exact: true,
      });
      const input = search.getByRole('combobox', {
        name: 'フリーワード検索',
        exact: true,
      });
      await expect(input).toBeVisible();
      await expect(input).toHaveAttribute('enterkeyhint', 'search');
      const form = search.locator('form');
      await expect(form).toHaveCount(1);
      await expect(
        form.locator(
          'button:not([type]), button[type="submit"], input[type="submit"], input[type="image"]',
        ),
      ).toHaveCount(0);

      const keyword = '入力だけでは検索しない_E2E';
      await input.fill(keyword);
      await expect(input).toHaveValue(keyword);
      await expect(page).toHaveURL(
        (url) => url.pathname === '/scenarios' && !url.searchParams.has('q'),
      );
      await input.press('Enter');
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/scenarios' &&
          url.searchParams.get('q') === keyword,
      );
    },
  );

  test(
    'PCでは常設パネルを表示し、モバイルでは絞り込みシートを開閉できる',
    {
      tag: [
        '@case:scenario-filter-controls-layout',
        '@variant:responsive',
        '@binding:main',
      ],
    },
    async ({ page, isMobile }) => {
      const panel = page.getByRole('region', {
        name: '絞り込み',
        exact: true,
      });
      const sheet = page.getByRole('dialog', {
        name: '絞り込み',
        exact: true,
      });
      // シート表示中は背景がアクセシビリティツリーから外れる。
      const trigger = page
        .locator('button[aria-haspopup="dialog"]')
        .filter({ hasText: /^\s*絞り込み\s*$/ });
      await expect(sheet).toBeHidden();
      if (isMobile) {
        await expect(panel).toBeHidden();
        await expect(trigger).toBeVisible();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await trigger.click();
        await expect(sheet).toBeVisible();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      } else {
        await expect(panel).toBeVisible();
        await expect(trigger).toBeHidden();
        const panelItems = await scenariosPage.getFilterItems();
        expect(panelItems.length).toBeGreaterThan(0);

        // 一覧の領域の幅が 1072px を下回ると、左のパネルが同じ項目のシートに替わる
        await scenariosPage.resizeListArea(1072);
        await expect(panel).toBeVisible();
        await expect(trigger).toBeHidden();
        await scenariosPage.resizeListArea(1071);
        await expect(panel).toBeHidden();
        await expect(trigger).toBeVisible();
        await trigger.click();
        await expect(sheet).toBeVisible();
        expect(await scenariosPage.getFilterItems()).toEqual(panelItems);
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await scenariosPage.resizeListArea(1072);
        await expect(panel).toBeVisible();
      }

      const filters = isMobile ? sheet : panel;
      for (const name of ['プレイ人数', 'システム', 'タグ']) {
        await expect(
          filters.getByRole('group', { name, exact: true }),
        ).toBeVisible();
      }
      await expect(
        filters.getByRole('button', { name: 'この条件で検索', exact: true }),
      ).toHaveCount(0);

      if (isMobile) {
        // 1回押すと「含む」、2回押すと「除外」になる
        const system = sheet
          .getByRole('group', { name: 'システム', exact: true })
          .getByRole('checkbox')
          .first();
        const show = sheet.getByRole('button', { name: /^\d+件を表示$/ });
        const initialLabel = await show.innerText();
        await system.click();
        await expect(page).toHaveURL(/(?:\?|&)systems=/);
        await system.click();
        await expect(page).toHaveURL(/(?:\?|&)notSystems=/);
        await expect(show).not.toHaveText(initialLabel);
        const count = Number.parseInt(await show.innerText(), 10);
        await show.click();
        await expect(sheet).toBeHidden();
        // 条件を選ぶとボタンに条件の数が付くため、名前の先頭で探す
        await expect(scenariosPage.filterButton).toHaveAttribute(
          'aria-expanded',
          'false',
        );
        await expect(scenariosPage.resultCount).toHaveText(
          `検索結果：${count}件`,
        );
        await expect(page).toHaveURL(/(?:\?|&)notSystems=/);
      }
    },
  );

  test(
    'システムをチェックした時点でURLへ反映する',
    {
      tag: [
        '@case:scenario-filter-system-cycle',
        '@variant:system-cycle',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await scenariosPage.openFilters();
      const firstSystem = scenariosPage.filters
        .getByRole('group', { name: 'システム' })
        .getByRole('checkbox')
        .first();
      await firstSystem.click();
      await expect(page).toHaveURL(/systems=/);
      await firstSystem.click();
      await expect(page).toHaveURL(/notSystems=/);
      await firstSystem.click();
      await expect(page).not.toHaveURL(/(?:systems|notSystems)=/i);
    },
  );

  test(
    '入力したキーワードをクリアできる',
    {
      tag: [
        '@case:legacy-scenario-filter-clear',
        '@variant:default',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const keyword = '存在しないシナリオ_E2E_12345';
      await scenariosPage.search(keyword);
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/scenarios' &&
          url.searchParams.get('q') === keyword,
      );

      await scenariosPage.openFilters();
      await expect(scenariosPage.clearFiltersButton).toBeVisible();
      await scenariosPage.clearFiltersButton.click();
      await expect(page).toHaveURL(
        (url) => url.pathname === '/scenarios' && !url.searchParams.has('q'),
      );
      await scenariosPage.closeFilters();
      await expect(scenariosPage.searchInput).toHaveValue('');
    },
  );

  test(
    '検索欄のタグ構文を左のチェックへ同期し、左の操作で除外・解除する',
    {
      tag: [
        '@case:scenario-filter-tag-query-sync',
        '@variant:query-sync',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const tag = scenariosPage.getOwnedTagFilter();
      await scenariosPage.search(`tags:${tag.name}`);
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(
            searchParams.get('tags') ?? '',
          ) &&
          !searchParams.has('notTags'),
      );
      const tagId = new URL(page.url()).searchParams.get('tags');
      await expect(scenariosPage.searchInput).toHaveValue(`tags:${tag.name} `);
      await scenariosPage.openFilters();
      await expect(tag.checkbox).toBeChecked();

      await tag.checkbox.click();
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          !searchParams.has('tags') &&
          searchParams.get('notTags') === tagId,
      );
      await expect(tag.checkbox).toHaveAccessibleName(`${tag.name}（除外）`);
      await tag.checkbox.click();
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          !searchParams.has('tags') &&
          !searchParams.has('notTags'),
      );
      await expect(tag.checkbox).toHaveAccessibleName(
        `${tag.name}（指定なし）`,
      );
      await scenariosPage.closeFilters();
      await expect(scenariosPage.searchInput).toHaveValue('');
    },
  );

  test(
    '左でタグを2回押すと検索欄と結果に除外を反映する',
    {
      tag: [
        '@case:scenario-filter-tag-ui-exclusion',
        '@variant:ui-exclusion',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await scenariosPage.openFilters();
      const tag = scenariosPage.getOwnedTagFilter();
      await expect(tag.checkbox.or(tag.expandButton).first()).toBeVisible();
      if (!(await tag.checkbox.isVisible())) await tag.expandButton.click();
      await expect(tag.checkbox).toHaveAccessibleName(
        `${tag.name}（指定なし）`,
      );

      const appOrigin = new URL(page.url()).origin;
      const taggedResult = page.waitForResponse((response) => {
        const { origin, pathname, searchParams } = new URL(response.url());
        return (
          origin === appOrigin &&
          pathname === '/api/scenarios/search' &&
          response.request().method() === 'GET' &&
          response.ok() &&
          /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(
            searchParams.get('tags') ?? '',
          ) &&
          !searchParams.has('notTags')
        );
      });
      await tag.checkbox.click();
      const taggedResponse = await taggedResult;
      const tagId = new URL(taggedResponse.url()).searchParams.get('tags');
      if (!tagId) throw new Error('検索APIのタグIDがありません。');
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          searchParams.get('tags') === tagId &&
          !searchParams.has('notTags'),
      );
      await expect(tag.checkbox).toBeChecked();
      const included: SearchResult = await taggedResponse.json();
      expect(included.scenarios).toHaveLength(1);
      const [taggedScenario] = included.scenarios;
      if (!taggedScenario) throw new Error('所有タグのシナリオがありません。');
      expect(taggedScenario.scenarioTags).toEqual(
        expect.arrayContaining([
          {
            tag: expect.objectContaining({ tagId, name: tag.name }),
          },
        ]),
      );

      const detailPath = `/scenarios/${taggedScenario.scenarioId}`;
      const taggedCard = scenariosPage.scenarioCards.and(
        page.locator(`a[href="${detailPath}"], a[href^="${detailPath}?"]`),
      );
      await scenariosPage.closeFilters();
      await expect(taggedCard).toBeVisible();
      await scenariosPage.openFilters();
      const excludedResult = page.waitForResponse((response) => {
        const { origin, pathname, searchParams } = new URL(response.url());
        return (
          origin === appOrigin &&
          pathname === '/api/scenarios/search' &&
          response.request().method() === 'GET' &&
          response.ok() &&
          !searchParams.has('tags') &&
          searchParams.get('notTags') === tagId
        );
      });
      await tag.checkbox.click();
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          !searchParams.has('tags') &&
          searchParams.get('notTags') === tagId,
      );
      await expect(tag.checkbox).toHaveAccessibleName(`${tag.name}（除外）`);
      await scenariosPage.closeFilters();
      await expect(scenariosPage.searchInput).toHaveValue(`-tags:${tag.name} `);
      const response = await excludedResult;
      const { scenarios }: SearchResult = await response.json();
      expect(scenarios.length).toBeGreaterThan(0);
      expect(
        scenarios.some(
          (scenario) =>
            scenario.scenarioId === taggedScenario.scenarioId ||
            scenario.scenarioTags?.some(
              ({ tag: resultTag }) =>
                resultTag.tagId === tagId || resultTag.name === tag.name,
            ),
        ),
      ).toBe(false);
      await expect(taggedCard).toHaveCount(0);
    },
  );

  test(
    '検索欄でタグの除外を確定すると左の行が除外になる',
    {
      tag: [
        '@case:scenario-filter-tag-query-exclusion',
        '@variant:query-exclusion',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const tag = scenariosPage.getOwnedTagFilter();
      await scenariosPage.search(`-tags:${tag.name}`);
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          !searchParams.has('tags') &&
          /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(
            searchParams.get('notTags') ?? '',
          ),
      );
      await expect(scenariosPage.searchInput).toHaveValue(`-tags:${tag.name} `);
      await scenariosPage.openFilters();
      await expect(tag.checkbox).toHaveAccessibleName(`${tag.name}（除外）`);
      await expect(
        tag.checkbox.getByText('除外', { exact: true }),
      ).toBeVisible();
    },
  );

  test(
    '存在しないタグ名は0件と見つからないメッセージを表示する',
    {
      tag: [
        '@case:scenario-filter-missing-tag',
        '@variant:missing-tag',
        '@binding:main',
      ],
    },
    async () => {
      const missingTag = '存在しないタグ_E2E_12345';
      await scenariosPage.search(`tags:${missingTag}`);

      await expect(scenariosPage.emptyMessage).toBeVisible();
      await expect(scenariosPage.resultCount).toHaveText('検索結果：0件');
      await expect(
        scenariosPage.listPane
          .getByRole('search', { name: 'シナリオ検索' })
          .getByRole('status'),
      ).toContainText(`タグ『${missingTag}』は見つかりません`);
    },
  );

  test(
    '見つからない除外タグは通知し、検索結果を表示する',
    {
      tag: [
        '@case:scenario-filter-missing-excluded-tag',
        '@variant:missing-excluded-tag',
        '@binding:main',
      ],
    },
    async () => {
      const missingTag = '存在しないタグ_E2E_12345';
      await scenariosPage.search(`-tags:${missingTag}`);
      await expect(
        scenariosPage.listPane
          .getByRole('search', { name: 'シナリオ検索' })
          .getByRole('status'),
      ).toContainText(`タグ『${missingTag}』は見つかりません`);
      await expect(scenariosPage.scenarioCards.first()).toBeVisible();
    },
  );

  test(
    'タグのキーと名前を補完して検索すると左のチェックに反映する',
    {
      tag: [
        '@case:scenario-filter-tag-name-completion',
        '@variant:name-completion',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const tag = scenariosPage.getOwnedTagFilter();
      const { searchInput, listPane } = scenariosPage;
      await searchInput.fill('ta');
      await searchInput.press('Tab');
      await expect(searchInput).toHaveValue('tags:');
      await expect(searchInput).toBeFocused();
      await page.keyboard.insertText(tag.name.slice(0, -1));

      const options = listPane.getByRole('listbox').getByRole('option');
      const target = listPane.getByRole('option', {
        name: tag.name,
        exact: true,
      });
      await expect(target).toBeVisible();
      const targetId = await target.getAttribute('id');
      for (const option of await options.all()) {
        if ((await option.getAttribute('id')) === targetId) break;
        await searchInput.press('ArrowDown');
      }
      await expect(target).toHaveAttribute('aria-selected', 'true');

      await searchInput.press('Enter');
      await expect(searchInput).toHaveValue(`tags:${tag.name} `);
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          !searchParams.has('tags') &&
          !searchParams.has('notTags'),
      );
      await searchInput.press('Enter');
      await expect(page).toHaveURL(
        ({ pathname, searchParams }) =>
          pathname === '/scenarios' &&
          /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(
            searchParams.get('tags') ?? '',
          ) &&
          !searchParams.has('notTags'),
      );
      await scenariosPage.openFilters();
      await expect(tag.checkbox).toBeChecked();
    },
  );

  test(
    'is:fav をEnterで確定した直後は補完候補を開かない',
    {
      tag: [
        '@case:scenario-filter-fav-completion',
        '@variant:fav-completion',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const { listPane, searchInput } = scenariosPage;
      const searchArea = listPane.getByRole('search', { name: 'シナリオ検索' });

      await searchInput.fill('is:fav');
      await expect(searchInput).toHaveAttribute('aria-expanded', 'false');
      await searchInput.press('Enter');
      expect(await searchInput.getAttribute('aria-expanded')).toBe('false');

      await expect(page).toHaveURL(/(?:\?|&)is=fav(?:&|$)/);
      await expect(searchInput).toHaveValue('is:fav ');
      await expect(searchInput).toHaveAttribute('aria-expanded', 'false');
      await expect(searchArea.getByRole('listbox')).toHaveCount(0);

      await searchInput.press('t');
      await expect(searchInput).toHaveValue('is:fav t');
      await expect(
        searchArea.getByRole('option', { name: 'tags:' }),
      ).toBeVisible();
    },
  );

  test(
    '未ログインでお気に入りを選ぶとログインを促す',
    {
      tag: [
        '@case:scenario-filter-guest-favorite',
        '@variant:guest-favorite',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const personalCategories = ['お気に入り', 'プレイ済み', '未プレイ'];
      const dialog = page.getByRole('dialog', { name: 'ログイン / 新規登録' });
      await scenariosPage.openFilters();
      const category = scenariosPage.filters.getByRole('radiogroup', {
        name: '分類',
      });
      const items = category.locator(
        '[data-scope="radio-group"][data-part="item"]',
      );
      // 件数は「すべて」にだけ付く
      await expect(items).toHaveText([/^すべて.*\d$/, ...personalCategories]);

      for (const name of personalCategories) {
        await items.filter({ hasText: name }).click();
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(
          'お気に入りやプレイ記録で絞り込むにはログインが必要です。',
        );
        await expect(page).not.toHaveURL(/(?:\?|&)is=/);
        // 選択を取り消したので、本物のラジオ（読み上げに使われる）も「すべて」のまま。
        // ダイアログ（モーダル）が開いている間は他の部分が支援技術から隠れるため、閉じてから確かめる
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(
          category.getByRole('radio', { name: /^すべて/ }),
        ).toBeChecked();
        await expect(category.getByRole('radio', { name })).not.toBeChecked();
      }

      for (const [query, subject] of [
        ['?is=fav', 'お気に入り'],
        ['?is=played', 'プレイ記録'],
        ['?notIs=fav', 'お気に入り'],
      ] as const) {
        await scenariosPage.goto(query);
        await expect(
          scenariosPage.listPane.getByText(
            `${subject}で絞り込むにはログインが必要です`,
          ),
        ).toBeVisible();
        await expect(
          scenariosPage.listPane.getByRole('button', {
            name: 'ログイン',
            exact: true,
          }),
        ).toBeVisible();
        await expect(scenariosPage.scenarioCards).toHaveCount(0);
      }
    },
  );
});
