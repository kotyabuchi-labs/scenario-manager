import { expect, test } from '@playwright/test';

import { createPublicSession } from '../../src/app/(main)/sessions/__mocks__/sessionMocks';
import { SessionsPage } from '../pages/sessions-page';

test.describe('募集一覧', () => {
  test(
    '募集一覧ページが表示される',
    {
      tag: [
        '@case:redesign-guest-recruitment-page',
        '@variant:title-and-heading',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessionsPage = new SessionsPage(page);
      await sessionsPage.goto();

      await expect(page).toHaveTitle(/募集/);
      await expect(
        sessionsPage.listPane.getByRole('heading', {
          name: '募集',
          level: 1,
          exact: true,
        }),
      ).toBeVisible();
    },
  );

  test(
    '公開卓のタブを置かず、募集の一覧をそのまま表示する',
    {
      tag: [
        '@case:redesign-guest-recruitment-page',
        '@variant:without-tabs',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessionsPage = new SessionsPage(page);
      await sessionsPage.goto();

      await expect(sessionsPage.listPane).toBeVisible();
      await expect(page.getByRole('tablist')).toHaveCount(0);
    },
  );

  test(
    '検索結果の件数が表示される',
    {
      tag: [
        '@case:redesign-guest-recruitment-page',
        '@variant:result-count',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessionsPage = new SessionsPage(page);
      await sessionsPage.goto();

      await expect(sessionsPage.resultCount).toHaveText(/^\d+件$/);
    },
  );

  test(
    '募集カードまたは空メッセージが表示される',
    {
      tag: [
        '@case:legacy-guest-recruitment-results',
        '@variant:cards-or-empty',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessionsPage = new SessionsPage(page);
      await sessionsPage.goto();

      await expect(sessionsPage.resultCount).toBeVisible();
      await expect(sessionsPage.resultCount).toHaveText(/^\d+件$/);
      const countText = (await sessionsPage.resultCount.textContent())?.trim();
      if (countText === '0件') {
        await expect(sessionsPage.emptyMessage).toBeVisible();
      } else {
        await expect(
          sessionsPage.recruitmentCards.first().getByRole('link'),
        ).toBeVisible();
      }
    },
  );

  test(
    '存在しないキーワードで絞り込むと空メッセージが表示される',
    {
      tag: [
        '@case:guest-public-recruitment-empty-search',
        '@variant:non-matching-keyword',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessionsPage = new SessionsPage(page);
      const keyword = '存在しない募集_E2E_12345';
      await sessionsPage.goto();
      await expect(sessionsPage.resultCount).toBeVisible();

      const origin = new URL(page.url()).origin;
      const [response] = await Promise.all([
        page.waitForResponse((response) => {
          const url = new URL(response.url());
          return (
            url.origin === origin &&
            response.request().method() === 'GET' &&
            url.pathname === '/api/sessions/search' &&
            url.searchParams.get('q') === keyword
          );
        }),
        sessionsPage.search(keyword),
      ]);
      expect(response.status()).toBe(200);
      expect(response.headers()['cache-control']).toBe('private, no-store');
      const searchResult: unknown = await response.json();
      expect(searchResult).toEqual({ sessions: [], totalCount: 0 });

      await expect(page).toHaveURL(
        (url) =>
          url.pathname === '/recruitments' &&
          url.searchParams.get('q') === keyword,
      );
      await expect(sessionsPage.resultCount).toHaveText('0件');
      await expect(sessionsPage.emptyMessage).toBeVisible();
      await expect(sessionsPage.recruitmentCards).toHaveCount(0);
    },
  );

  test(
    '並び替えを変更するとURLに反映される',
    {
      tag: [
        '@case:redesign-guest-recruitment-page',
        '@variant:sort',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      // 募集が0件の環境でも並び替えを操作できるようにする。
      await page.route('**/api/sessions/search?**', (route) =>
        route.fulfill({
          json: { sessions: [createPublicSession()], totalCount: 1 },
        }),
      );
      const sessionsPage = new SessionsPage(page);
      await sessionsPage.goto();

      const dateOrder = sessionsPage.sortGroup.getByRole('radio', {
        name: '開催日順',
        exact: true,
      });
      await expect(dateOrder).toBeChecked();

      for (const [label, value] of [
        ['新着順', 'created_desc'],
        ['残り席順', 'seats_desc'],
      ] as const) {
        const option = sessionsPage.sortGroup.getByRole('radio', {
          name: label,
          exact: true,
        });
        await option.click();
        await expect(page).toHaveURL(
          (url) => url.searchParams.get('publicSort') === value,
        );
        await expect(option).toBeChecked();
      }

      await dateOrder.click();
      await expect(page).toHaveURL(
        (url) => !url.searchParams.has('publicSort'),
      );
      await expect(dateOrder).toBeChecked();
    },
  );
});
