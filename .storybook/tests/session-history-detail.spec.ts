import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

const sessionId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const scenarioId = '01ARZ3NDEKTSV4RRFFQ69G5FBA';

const viewports = [
  {
    variant: 'desktop-1920',
    story: 'pages-sessions-履歴の詳細--default',
    size: { width: 1920, height: 1080 },
  },
  {
    variant: 'mobile-390',
    story: 'pages-sessions-履歴の詳細--mobile',
    size: { width: 390, height: 844 },
  },
] as const;

for (const viewport of viewports) {
  test(
    `完了したセッションの詳細はGM・シナリオ・セッション詳細へのリンクを出す（${viewport.variant}）`,
    {
      tag: [
        '@case:storybook-session-history-detail-links',
        `@variant:${viewport.variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport.size);
      await openStory(page, viewport.story);
      const detail = page.getByRole('article');
      const links = [
        [
          detail.getByRole('link', { name: /^GM\s*しおり$/ }),
          '/users/@shiori_gm',
        ],
        [
          detail.getByRole('link', { name: /^シナリオ\s*廃線ラストトレイン$/ }),
          `/scenarios/${scenarioId}`,
        ],
        [
          detail
            .getByRole('complementary', { name: 'セッションの案内' })
            .getByRole('link', { name: /廃線ラストトレイン/ }),
          `/scenarios/${scenarioId}`,
        ],
        [
          detail.getByRole('link', {
            name: 'セッション詳細を開く',
            exact: true,
          }),
          `/sessions/${sessionId}`,
        ],
      ] as const;
      for (const [link, href] of links) {
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', href);
      }
    },
  );
}

test(
  'スマホでは完了したセッションの詳細の上に過去のセッション一覧へ戻るリンクを出す',
  {
    tag: [
      '@case:storybook-session-history-detail-back',
      '@variant:mobile-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openStory(page, 'pages-sessions-履歴の詳細--mobile');
    const backLink = page
      .getByRole('link', { name: '一覧に戻る', exact: true })
      .filter({ visible: true });
    await expect(backLink).toHaveCount(1);
    await expect(backLink).toHaveAttribute('href', '/sessions/history');
  },
);

test(
  '参加履歴が無い過去のセッションでは公開卓を探すリンクだけを出す',
  {
    tag: [
      '@case:storybook-session-history-empty',
      '@variant:empty-1280',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openStory(page, 'pages-sessions-履歴--empty');
    const main = page.getByRole('main');
    await expect(main.getByText('参加履歴はまだありません')).toBeVisible();
    await expect(
      main.getByRole('link', { name: '公開卓を探す' }),
    ).toHaveAttribute('href', '/recruitments');
    await expect(
      main.getByRole('link', { name: 'セッションを作成する' }),
    ).toHaveCount(0);
  },
);
