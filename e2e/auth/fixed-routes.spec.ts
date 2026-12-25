import { expect, test } from '@playwright/test';

import { ScenariosPage } from '../pages/scenarios-page';
import { SessionsPage } from '../pages/sessions-page';

import type { Page } from '@playwright/test';

const expectSessionCreation = async (page: Page) => {
  await expect(page).toHaveURL(/\/sessions\/new$/);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'セッションを作成',
      exact: true,
    }),
  ).toBeVisible();
};

test.describe('シナリオの固定ルート', () => {
  test(
    'シナリオの一覧から登録の画面へ進める',
    {
      tag: [
        '@case:auth-scenario-create-route',
        '@variant:scenario-create-link',
        '@binding:main',
      ],
    },
    async ({ page, isMobile }) => {
      const scenarios = new ScenariosPage(page);
      await scenarios.goto();
      if (isMobile) {
        await page.getByRole('button', { name: 'メニューを開く' }).click();
        await page
          .getByRole('region', { name: 'クイック操作' })
          .getByRole('button', { name: 'シナリオ登録', exact: true })
          .click();
      } else {
        await page
          .getByRole('banner')
          .getByRole('link', { name: 'シナリオを登録', exact: true })
          .click();
      }

      await expect(page).toHaveURL(/\/scenarios\/new$/);
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: 'シナリオを登録',
          exact: true,
        }),
      ).toBeVisible();
    },
  );
});

test.describe('セッションの固定ルート', () => {
  test(
    'セッション一覧から作成と履歴を開ける',
    {
      tag: [
        '@case:auth-session-personal-routes',
        '@variant:personal-links',
        '@binding:main',
      ],
    },
    async ({ page, isMobile }) => {
      await test.step('セッション一覧から作成フォームを開ける', async () => {
        await page.goto('/sessions');
        if (isMobile) {
          await page
            .getByRole('button', { name: 'メニューを開く' })
            .filter({ visible: true })
            .first()
            .click();
          await page.getByRole('button', { name: 'セッション募集' }).click();
        } else {
          await page
            .getByRole('link', { name: 'セッションを作成', exact: true })
            .filter({ visible: true })
            .click();
        }
        await expectSessionCreation(page);
      });

      await test.step('セッション一覧から過去のセッションを開ける', async () => {
        const sessions = new SessionsPage(page);
        await sessions.gotoPersonal('upcoming');
        const origin = new URL(page.url()).origin;
        const overviewResponse = page.waitForResponse((response) => {
          const url = new URL(response.url());
          return (
            url.origin === origin &&
            response.request().method() === 'GET' &&
            url.pathname === '/api/sessions/history/overview'
          );
        });
        await (await sessions.showHistoryLink()).click();

        await expect(page).toHaveURL(/\/sessions\/history$/);
        // 共有環境の履歴件数は変わるため、件数ではなく応答の形と集計の年を確かめる。
        const overview = await overviewResponse;
        expect(overview.status()).toBe(200);
        expect(overview.headers()['cache-control']).toBe('private, no-store');
        const tokyoYear = Number(
          new Intl.DateTimeFormat('en', {
            timeZone: 'Asia/Tokyo',
            year: 'numeric',
          }).format(new Date()),
        );
        expect(await overview.json()).toMatchObject({
          year: tokyoYear,
          summary: {
            sessionCount: expect.any(Number),
            keeperCount: expect.any(Number),
            playMinutes: expect.any(Number),
            companionCount: expect.any(Number),
          },
          facets: {
            roles: {
              keeper: expect.any(Number),
              player: expect.any(Number),
              spectator: expect.any(Number),
            },
            statuses: {
              completed: expect.any(Number),
              cancelled: expect.any(Number),
            },
            systems: expect.any(Array),
          },
        });
        await expect(
          page.getByRole('heading', {
            level: 1,
            name: '過去のセッション',
            exact: true,
          }),
        ).toBeVisible();
      });
    },
  );

  test(
    '募集一覧から作成フォームを開ける',
    {
      tag: [
        '@case:auth-recruitment-create-route',
        '@variant:recruitment-link',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.goto('/recruitments');
      const recruitLink = page
        .getByRole('banner')
        .getByRole('link', { name: 'セッションを募集', exact: true });
      if (await recruitLink.isVisible()) {
        await recruitLink.click();
      } else {
        await page.getByRole('button', { name: 'メニューを開く' }).click();
        await page
          .getByRole('region', { name: 'クイック操作' })
          .getByRole('button', { name: 'セッション募集', exact: true })
          .click();
      }
      await expectSessionCreation(page);
    },
  );
});
