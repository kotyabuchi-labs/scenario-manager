import { expect, endedSessionTest as test } from '../fixtures/test';

test(
  '確定した参加者は終わったセッションを履歴の詳細で開ける',
  {
    tag: [
      '@case:session-history-detail-ended',
      '@variant:confirmed-player',
      '@binding:main',
    ],
  },
  async ({ endedSessionFixture, asActor }) => {
    const { sessionId } = endedSessionFixture;
    const page = await (await asActor('confirmed-player')).newPage();

    await page.goto(`/sessions/history/${sessionId}`);

    await expect(page).toHaveURL(
      (url) => url.pathname === `/sessions/history/${sessionId}`,
    );
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: `E2E session ${sessionId}`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByText('あなたはPL', { exact: true }).filter({ visible: true }),
    ).toBeVisible();
  },
);

test(
  '終わっていないセッションを履歴の詳細URLで開くと通常の詳細に移る',
  {
    tag: [
      '@case:session-history-detail-ongoing-redirect',
      '@variant:confirmed-player',
      '@binding:main',
    ],
  },
  async ({ sessionFixture, asActor }) => {
    const { sessionId } = sessionFixture;
    const page = await (await asActor('confirmed-player')).newPage();

    await page.goto(`/sessions/history/${sessionId}`);

    await expect(page).toHaveURL(
      (url) => url.pathname === `/sessions/${sessionId}`,
    );
    await expect(
      page
        .getByRole('heading', {
          level: 1,
          name: `E2E session ${sessionId}`,
          exact: true,
        })
        .filter({ visible: true }),
    ).toBeVisible();
  },
);
