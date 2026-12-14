import { expect, test } from '@playwright/test';

import { ImportPage } from '../pages/import-page';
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
    '一覧とインポートの両方から手動入力へ進める',
    {
      tag: [
        '@case:auth-scenario-manual-entry-routes',
        '@variant:manual-entry',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const expectManualEntry = async () => {
        await expect(page).toHaveURL(/\/scenarios\/new$/);
        await expect(
          page.getByRole('heading', {
            level: 1,
            name: 'シナリオを登録',
            exact: true,
          }),
        ).toBeVisible();
      };

      await test.step('シナリオ一覧で登録ダイアログを開き、手動入力に進める', async () => {
        const scenarios = new ScenariosPage(page);
        await scenarios.goto();
        const registerButton = page.getByRole('banner').getByRole('button', {
          name: 'シナリオを登録',
          exact: true,
        });
        if (await registerButton.isVisible()) {
          await registerButton.click();
        } else {
          await page.getByRole('button', { name: 'メニューを開く' }).click();
          await page
            .getByRole('region', { name: 'クイック操作' })
            .getByRole('button', { name: 'シナリオ登録', exact: true })
            .click();
        }

        await page
          .getByRole('dialog', { name: 'シナリオを登録', exact: true })
          .getByRole('link', { name: '手動で入力', exact: true })
          .click();
        await expectManualEntry();
      });

      await test.step('インポートページから手動入力ページを開ける', async () => {
        const importPage = new ImportPage(page);
        await importPage.goto();
        await page
          .getByRole('link', {
            name: '手動で入力する場合はこちら',
            exact: true,
          })
          .filter({ visible: true })
          .click();
        await expectManualEntry();
      });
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
