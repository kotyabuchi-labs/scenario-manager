import { expect, test } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

const openStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const userSections = ['主催中の募集', '遊んだセッション', '書いたレビュー'];

const boxOf = async (target: Locator) => {
  const box = await target.boundingBox();
  if (box === null) throw new Error('要素が表示されていません');
  return box;
};

// スマホでは詳細の目次を「目次」ボタンのダイアログで開く。
for (const target of [
  {
    variant: 'scenario-390',
    caseId: 'storybook-scenario-detail-toc-mobile',
    story: 'pages-scenarios-詳細--mobile',
    name: 'シナリオ',
  },
  {
    variant: 'user-390',
    caseId: 'storybook-user-detail-toc-mobile',
    story: 'pages-users-詳細--own-profile-mobile',
    name: 'ユーザー',
  },
] as const) {
  test(
    `スマホの${target.name}詳細は目次をダイアログで開閉できる`,
    {
      tag: [
        `@case:${target.caseId}`,
        `@variant:${target.variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(mobile);
      await openStory(page, target.story);
      const tocButton = page
        .getByRole('button', { name: '目次', exact: true })
        .filter({ visible: true });
      const toc = page.getByRole('dialog', { name: '目次' });
      await tocButton.click();
      await expect(toc).toBeVisible();
      await toc
        .getByRole('button', { name: '目次を閉じる', exact: true })
        .click();
      await expect(toc).toBeHidden();
      await expect(tocButton).toBeFocused();
      await tocButton.click();
      await expect(toc).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(toc).toBeHidden();
    },
  );
}

test(
  'シナリオ詳細の配布リンク・非表示コメントの表示・ネタバレ表示を切り替えられる',
  {
    tag: [
      '@case:storybook-scenario-detail-controls',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-scenarios-詳細--default');

    const distribution = page.getByRole('link', {
      name: /（別タブで開く）$/,
    });
    await expect(distribution).toHaveAttribute(
      'href',
      'https://example.com/scenarios/umibe',
    );
    await expect(distribution).toHaveAttribute('target', '_blank');

    // 他の人のレビューを隠すと消え、「非表示コメントを表示」で再表示ボタンつきで戻る
    const hideRen = page.getByRole('button', {
      name: 'レンさんのレビューを非表示',
    });
    await hideRen.click();
    await expect(hideRen).toHaveCount(0);
    const showHidden = page.getByRole('checkbox', {
      name: '非表示コメントを表示',
    });
    await expect(showHidden).not.toBeChecked();
    await page.getByText('非表示コメントを表示', { exact: true }).click();
    await expect(showHidden).toBeChecked();
    await expect(
      page.getByRole('button', { name: 'レンさんのレビューを再表示' }),
    ).toBeVisible();

    // ネタバレ動画は覆いで隠れ、「ネタバレ表示」で全部の覆いを外せる
    const spoilerOverlay = page.getByRole('button', {
      name: /^ネタバレ表示（/,
    });
    await expect(spoilerOverlay).toHaveCount(1);
    const spoilerSwitch = page.getByRole('checkbox', {
      name: 'ネタバレ表示',
      exact: true,
    });
    await expect(spoilerSwitch).not.toBeChecked();
    await page.getByText('ネタバレ表示', { exact: true }).last().click();
    await expect(spoilerSwitch).toBeChecked();
    await expect(spoilerOverlay).toHaveCount(0);
  },
);

test(
  '自分のユーザー詳細はプロフィール設定へのリンクを出す',
  {
    tag: [
      '@case:storybook-user-detail-own-profile-link',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-users-詳細--own-profile');
    const link = page.getByRole('link', { name: /プロフィール/ }).filter({
      has: page.locator('svg'),
    });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', '/profile');
  },
);

test(
  'PC のユーザー詳細はプロフィールを左、節を右に並べ、節の右に目次を出す',
  {
    tag: [
      '@case:storybook-user-detail-layout-desktop',
      '@variant:layout-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(desktop);
    await openStory(page, 'pages-users-詳細--own-profile');
    const profile = await boxOf(page.getByRole('region', { name: 'しおり' }));
    const toc = await boxOf(page.getByRole('navigation', { name: '目次' }));
    for (const name of userSections) {
      const section = await boxOf(
        page.getByRole('region', { name, exact: true }),
      );
      expect(section.x).toBeGreaterThanOrEqual(profile.x + profile.width);
      expect(toc.x).toBeGreaterThanOrEqual(section.x + section.width);
    }
    await expect(
      page.getByRole('button', { name: '目次', exact: true }),
    ).toBeHidden();
    await expect(
      page.getByRole('link', { name: 'プロフィールを編集' }),
    ).toBeVisible();
  },
);

test(
  'スマホのユーザー詳細はプロフィールのあとに節を1列で並べ、目次を下から開く',
  {
    tag: [
      '@case:storybook-user-detail-layout-mobile',
      '@variant:layout-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(mobile);
    await openStory(page, 'pages-users-詳細--own-profile-mobile');
    let above = await boxOf(page.getByRole('region', { name: 'しおり' }));
    for (const name of userSections) {
      const section = await boxOf(
        page.getByRole('region', { name, exact: true }),
      );
      expect(section.y).toBeGreaterThanOrEqual(above.y + above.height);
      // 横に並んでいれば、左右の範囲が重ならない
      expect(section.x).toBeLessThan(above.x + above.width);
      expect(above.x).toBeLessThan(section.x + section.width);
      above = section;
    }
    // 右の目次は出さず、ボタンで開く
    await expect(page.getByRole('navigation', { name: '目次' })).toBeHidden();
    await page
      .getByRole('button', { name: '目次', exact: true })
      .filter({ visible: true })
      .click();
    const toc = page.getByRole('dialog', { name: '目次' });
    await expect(toc.getByRole('link')).toHaveText(userSections);
    // 開くときの動きが終わると、画面の下端に付く
    await expect
      .poll(async () => {
        const { y, height } = await boxOf(toc);
        return Math.round(y + height);
      })
      .toBe(mobile.height);
    expect((await boxOf(toc)).y).toBeGreaterThan(0);
  },
);

for (const viewport of [
  {
    variant: 'desktop-1920',
    story: 'pages-sessions-詳細--default',
    size: desktop,
  },
  { variant: 'mobile-390', story: 'pages-sessions-詳細--mobile', size: mobile },
] as const) {
  test(
    `セッション詳細の見出しの下にシナリオへのリンクを出す（${viewport.variant}）`,
    {
      tag: [
        '@case:storybook-session-detail-scenario-link',
        `@variant:${viewport.variant}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport.size);
      await openStory(page, viewport.story);
      const detail = page.getByRole('region', { name: 'セッション詳細' });
      const scenario = detail
        .getByText('シナリオ:', { exact: false })
        .getByRole('link');
      await expect(scenario).toBeVisible();
      await expect(scenario).toHaveAttribute(
        'href',
        /^\/scenarios\/[0-9A-Z]{26}$/,
      );
    },
  );
}

test(
  'スマホのセッション詳細は上にセッション一覧へ戻るリンクを出す',
  {
    tag: [
      '@case:storybook-session-detail-back-mobile',
      '@variant:mobile-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize(mobile);
    await openStory(page, 'pages-sessions-詳細--mobile');
    const backLink = page
      .getByRole('link', { name: '一覧に戻る', exact: true })
      .filter({ visible: true });
    await expect(backLink).toHaveCount(1);
    await expect(backLink).toHaveAttribute('href', '/sessions');
  },
);
