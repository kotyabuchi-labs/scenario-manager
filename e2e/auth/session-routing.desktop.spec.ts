import { expect, test } from '@playwright/test';

import { cleanupE2ESession, generateE2ESessionName } from '../helpers/cleanup';
import { SessionNewPage } from '../pages/session-new-page';
import { SessionsPage } from '../pages/sessions-page';

import type { Page } from '@playwright/test';

const countSessionListRequests = (page: Page) => {
  let count = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/sessions/')) {
      count += 1;
    }
  });
  return () => count;
};

const expectTwoPanes = async ({ listPane, detailPane }: SessionsPage) => {
  await expect(listPane).toBeVisible();
  await expect(detailPane).toBeVisible();
  await expect(
    detailPane.locator(':scope > div > [data-can-scroll-down]'),
  ).toHaveCSS('overflow-y', 'auto');

  const listBox = await listPane.boundingBox();
  const detailBox = await detailPane.boundingBox();
  if (!listBox || !detailBox) {
    throw new Error('一覧と詳細の位置を取得できませんでした');
  }
  expect(listBox.x + listBox.width).toBeLessThanOrEqual(detailBox.x);
};

test.describe('セッション一覧と詳細のルーティング', () => {
  // 同じワーカー内で作成したセッションを使い回す。
  test.describe.configure({ mode: 'default' });
  test.use({ viewport: { width: 1360, height: 900 } });

  const firstSession = { id: '', name: generateE2ESessionName('routing-1') };
  const secondSession = { id: '', name: generateE2ESessionName('routing-2') };
  const fixtures = [firstSession, secondSession];
  const listUrl = '/sessions?upcomingSort=created_desc';

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: 'e2e/.auth/user.json',
    });
    try {
      const page = await context.newPage();
      const sessionNewPage = new SessionNewPage(page);
      for (const session of fixtures) {
        await sessionNewPage.goto();
        await sessionNewPage.fillMinimum(
          session.name,
          'セッションの2ペインを検証するテストデータ',
        );
        await sessionNewPage.submit();
        await page.waitForURL(/\/sessions\/(?!new$)[^/]+$/);
        session.id = new URL(page.url()).pathname.split('/').at(-1) ?? '';
      }
    } finally {
      await context.close();
    }
  });

  test.afterAll(async () => {
    await Promise.all(
      fixtures
        .filter(({ id }) => id !== '')
        .map(({ id }) => cleanupE2ESession(id)),
    );
  });

  test(
    '一覧から開くと2ペインで詳細を表示し、リロード後も保つ',
    {
      tag: [
        '@case:redesign-auth-session-routing',
        '@variant:two-pane-reload',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessions = new SessionsPage(page);
      const card = sessions.listPane.getByRole('link', {
        name: firstSession.name,
        exact: true,
      });
      const listHeading = sessions.listPane.getByRole('heading', {
        level: 2,
        name: 'セッション',
        exact: true,
      });
      const detailHeading = sessions.detailPane.getByRole('heading', {
        level: 1,
        name: firstSession.name,
        exact: true,
      });

      await page.goto(listUrl);
      await card.click();
      await expect(page).toHaveURL(
        `/sessions/${firstSession.id}?upcomingSort=created_desc`,
      );
      await expectTwoPanes(sessions);
      await expect(card).toHaveAttribute('aria-current', 'page');
      await expect(listHeading).toBeVisible();
      await expect(detailHeading).toBeVisible();
      await expect(sessions.detailPane).toHaveCSS('animation-name', 'none');

      await page.reload();
      await expectTwoPanes(sessions);
      await expect(card).toHaveAttribute('aria-current', 'page');
      await expect(listHeading).toBeVisible();
      await expect(detailHeading).toBeVisible();
      await expect(sessions.detailPane).toHaveCSS('animation-name', 'none');
    },
  );

  test(
    '左の一覧から別の詳細へ移っても一覧取得APIを呼び直さない',
    {
      tag: [
        '@case:redesign-auth-session-routing',
        '@variant:switch-detail-cache',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessions = new SessionsPage(page);
      const getListRequestCount = countSessionListRequests(page);
      const firstCard = sessions.listPane.getByRole('link', {
        name: firstSession.name,
        exact: true,
      });
      const secondCard = sessions.listPane.getByRole('link', {
        name: secondSession.name,
        exact: true,
      });

      await page.goto(listUrl);
      await firstCard.click();
      await expect(firstCard).toHaveAttribute('aria-current', 'page');
      await expect(
        sessions.detailPane.getByRole('heading', {
          level: 1,
          name: firstSession.name,
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        sessions.listPane.getByRole('status', { name: /読み込み中/ }),
      ).toHaveCount(0);
      const listRequestsBefore = getListRequestCount();
      expect(listRequestsBefore).toBeGreaterThan(0);

      await secondCard.click();
      await expect(page).toHaveURL(
        `/sessions/${secondSession.id}?upcomingSort=created_desc`,
      );
      await expect(secondCard).toHaveAttribute('aria-current', 'page');
      await expect(
        sessions.detailPane.getByRole('heading', {
          level: 1,
          name: secondSession.name,
          exact: true,
        }),
      ).toBeVisible();
      expect(getListRequestCount()).toBe(listRequestsBefore);
    },
  );

  test(
    '詳細から一覧へ戻ると一覧の viewport の位置とカードのフォーカスを復元する',
    {
      tag: [
        '@case:redesign-auth-session-routing',
        '@variant:return-focus',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize({ width: 1360, height: 480 });
      const { listPane, detailPane } = new SessionsPage(page);
      const listViewport = listPane.locator(
        '[data-browse-panel="list"] > div > [data-can-scroll-down]',
      );
      const compactViewport = listPane.locator(
        '[data-browse-panel="compact"] > div > [data-can-scroll-down]',
      );
      const card = listPane
        .getByRole('region', { name: '日程調整・募集中', exact: true })
        .getByRole('link', { name: firstSession.name, exact: true });
      const groups = listPane.getByRole('radiogroup', {
        name: '表示の切り替え',
      });
      const group = groups.getByRole('radio', { name: /^募集中/ });
      const groupedListUrl = `${listUrl}&group=recruiting`;

      await page.goto(listUrl);
      await groups.getByText('募集中', { exact: true }).click();
      await expect(page).toHaveURL(groupedListUrl);
      await card.scrollIntoViewIfNeeded();
      const listTop = await listViewport.evaluate(
        (element) => element.scrollTop,
      );
      await card.click();
      await expect(page).toHaveURL(
        `/sessions/${firstSession.id}?upcomingSort=created_desc&group=recruiting`,
      );
      await expect(card).toHaveAttribute('aria-current', 'page');
      await compactViewport.evaluate((element, savedTop) => {
        element.scrollTop = savedTop > 0 ? 0 : element.scrollHeight;
      }, listTop);
      const backLink = listPane.getByRole('link', {
        name: '一覧に戻る',
        exact: true,
      });
      const compact = listPane.getByRole('navigation', { name: 'セッション' });
      await expect(
        compact.getByRole('combobox', { name: '表示の切り替え' }),
      ).toHaveText(/募集中/);
      await expect(
        detailPane.getByRole('link', { name: '一覧に戻る', exact: true }),
      ).toHaveCount(0);
      await expect(backLink).toHaveAttribute('href', groupedListUrl);
      await backLink.click();

      await expect(page).toHaveURL(groupedListUrl);
      await expect(group).toBeChecked();
      await expect(card).toBeFocused();
      await expect
        .poll(() => listViewport.evaluate((element) => element.scrollTop))
        .toBeCloseTo(listTop, 0);
    },
  );

  test(
    '終わっていないセッションを履歴の詳細URLで開くと通常の詳細に移る',
    {
      tag: [
        '@case:redesign-auth-session-routing',
        '@variant:history-redirect',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessions = new SessionsPage(page);

      await page.goto(`/sessions/history/${firstSession.id}`);
      await expect(page).toHaveURL(`/sessions/${firstSession.id}`);
      await expectTwoPanes(sessions);
      await expect(
        sessions.listPane.getByRole('heading', {
          level: 2,
          name: 'セッション',
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        sessions.detailPane.getByRole('heading', {
          level: 1,
          name: firstSession.name,
          exact: true,
        }),
      ).toBeVisible();
      await expect(sessions.detailPane).toHaveCSS('animation-name', 'none');
    },
  );

  test(
    '主催者が募集の詳細URLを直接開くとセッション詳細に移る',
    {
      tag: [
        '@case:redesign-auth-session-routing',
        '@variant:owner-recruitment-redirect',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const sessions = new SessionsPage(page);

      await page.goto(`/recruitments/${firstSession.id}`);
      await expect(page).toHaveURL(`/sessions/${firstSession.id}`);
      await expectTwoPanes(sessions);
      await expect(
        sessions.listPane.getByRole('heading', {
          level: 2,
          name: 'セッション',
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        sessions.detailPane.getByRole('heading', {
          level: 1,
          name: firstSession.name,
          exact: true,
        }),
      ).toBeVisible();
    },
  );
});
