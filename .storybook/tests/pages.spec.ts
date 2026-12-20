import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const openPageStory = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

test(
  'セッション作成の入力済み状態を1600pxで表示する',
  {
    tag: [
      '@case:storybook-pages-session-create-filled',
      '@variant:filled-1600',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openPageStory(page, 'pages-sessions-作成--filled');

    const toc = page.getByRole('navigation', { name: '目次' });
    const markers = toc.locator('[data-complete]');
    await expect(markers).toHaveCount(4);
    await expect(toc.getByRole('link', { name: /基本情報/ })).toHaveAttribute(
      'aria-current',
      'location',
    );
    for (const marker of await markers.all()) {
      await expect(marker).toHaveCSS('width', '24px');
      await expect(marker).toHaveCSS('height', '24px');
    }
    await expect(toc.locator('[data-complete="true"]')).toHaveCount(2);

    const preview = page.getByRole('complementary', {
      name: '募集での見え方',
    });
    const previewCard = preview.getByRole('article');
    await expect(previewCard).toHaveCSS(
      'grid-template-columns',
      /^\d+(\.\d+)?px$/,
    );
    const previewTitle = previewCard.getByRole('heading', {
      name: '深海卓 第2回',
      level: 3,
    });
    await expect(previewTitle).toBeVisible();
    const dateBox = await previewCard
      .getByText('12月', { exact: true })
      .boundingBox();
    const phaseBox = await previewCard
      .getByText('募集中', { exact: true })
      .boundingBox();
    if (!dateBox || !phaseBox)
      throw new Error('日付と状態が表示されていません');
    expect(dateBox.y).toBeLessThan(phaseBox.y);
    const form = page.getByRole('form', { name: 'セッションを作成' });
    await expect(form.locator('[data-can-scroll-down]')).toHaveCSS(
      'scrollbar-width',
      'none',
    );
    const settings = form.getByRole('region', { name: '日程と募集の設定' });
    await expect(
      settings.getByRole('group', { name: '日時の入力' }),
    ).toBeAttached();
    for (const name of ['開催開始日時 1', '開催終了日時 1', '使用ツール']) {
      await expect(settings.getByLabel(name, { exact: true })).toHaveCSS(
        'height',
        '48px',
      );
    }
  },
);

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
]) {
  for (const [id, heading, fontSize, fontWeight] of [
    ['pages-sessions-一覧--default', 'セッション', '26px', '600'],
    ['pages-sessions-履歴--default', '過去のセッション', null, null],
    [
      `pages-sessions-作成--${viewport.width > 1000 ? 'default' : 'mobile'}`,
      'セッションを作成',
      '26px',
      '600',
    ],
    [
      `pages-scenarios-作成--${viewport.width > 1000 ? 'default' : 'mobile'}`,
      'シナリオを登録',
      null,
      null,
    ],
    [
      `pages-scenarios-インポート--${viewport.width > 1000 ? 'default' : 'mobile'}`,
      '配布ページから読み込む',
      null,
      null,
    ],
    ['pages-recruitments-一覧--default', '募集', '26px', '600'],
    [
      'pages-sessions-詳細--default',
      '深淵の呼び声 - 第1回セッション',
      '32px',
      '700',
    ],
    [
      'pages-recruitments-詳細--default',
      '深淵の呼び声 - 第1回セッション',
      '32px',
      '700',
    ],
  ] as const) {
    test(
      `${id} ${viewport.width}pxでアプリの枠を含めて表示できる`,
      {
        tag: (() => {
          const stories = new Map([
            ['pages-sessions-一覧', 'session-list'],
            ['pages-sessions-履歴', 'session-history'],
            ['pages-sessions-作成', 'session-create'],
            ['pages-scenarios-作成', 'scenario-create'],
            ['pages-scenarios-インポート', 'scenario-import'],
            ['pages-recruitments-一覧', 'recruitment-list'],
            ['pages-sessions-詳細', 'session-detail'],
            ['pages-recruitments-詳細', 'recruitment-detail'],
          ]);
          const story = stories.get(id.split('--')[0] ?? '');
          if (!story) throw new Error('ページStoryの登録がありません。');
          return [
            `@case:storybook-${story}-shell`,
            `@variant:${story}-${viewport.width}`,
            '@binding:main',
          ];
        })(),
      },
      async ({ page }) => {
        await page.setViewportSize(viewport);
        const dataRequests: string[] = [];
        page.on('request', (request) => {
          if (/\/auth\/v1|\/rest\/v1/.test(request.url()))
            dataRequests.push(request.url());
        });
        await openPageStory(page, id);
        const title = page.getByRole('heading', {
          name: heading,
          level: 1,
          exact: true,
        });
        await expect(title).toBeVisible();
        if (fontSize && fontWeight) {
          await expect(title).toHaveCSS('font-size', fontSize);
          await expect(title).toHaveCSS('font-weight', fontWeight);
        }
        const sideMenu = page.getByRole('complementary', {
          name: 'メインナビゲーション',
        });
        const bottomNav = page.getByRole('navigation', {
          name: 'モバイルナビゲーション',
        });
        if (viewport.width > 1000) {
          await expect(sideMenu).toBeVisible();
          await expect(bottomNav).toBeHidden();
        } else {
          await expect(sideMenu).toBeHidden();
          await expect(bottomNav).toBeVisible();
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(viewport.width + 1);
        expect(dataRequests).toEqual([]);
      },
    );
  }

  test(
    `全画面2ペイン ${viewport.width}pxで詳細内の目次が動く`,
    {
      tag: [
        viewport.width === 390
          ? '@case:storybook-session-list-detail-toc-mobile'
          : '@case:storybook-session-list-detail-toc',
        `@variant:detail-toc-${viewport.width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await openPageStory(page, 'pages-sessions-一覧--detail-open');
      const list = page.getByRole('region', { name: 'セッション一覧' });
      const detail = page.getByRole('region', { name: 'セッション詳細' });
      const detailViewport = detail.locator(
        ':scope > div > [data-can-scroll-down]',
      );
      await expect(detail).toBeVisible();
      if (viewport.width > 1000) {
        await expect(list).toBeVisible();
        await expect(list.locator('a[aria-current="page"]')).toHaveCount(1);
      } else {
        await expect(list).toBeHidden();
      }
      const tocButton = detail.getByRole('button', {
        name: '目次',
        exact: true,
      });
      const tocNavigation = detail.getByRole('navigation', { name: '目次' });
      await expect(tocButton.or(tocNavigation)).toBeVisible();
      // ドロワーはモーダルで、開くと背景の詳細が読み上げの対象外になるので、
      // スクロール位置は開く前に読んでおく。
      const pageTop = await page.evaluate(() => window.scrollY);
      const detailTop = await detailViewport.evaluate(
        (element) => element.scrollTop,
      );
      if (viewport.width === 390) await expect(tocButton).toBeVisible();
      const useDrawer = await tocButton.isVisible();
      if (useDrawer) await tocButton.click();
      const toc = useDrawer
        ? page.getByRole('dialog', { name: '目次' })
        : tocNavigation;
      if (viewport.width === 390) {
        await test.step('目次を明示的に閉じるとボタンにフォーカスが戻り、開き直せる', async () => {
          await expect(toc).toBeVisible();
          await toc
            .getByRole('button', { name: '目次を閉じる', exact: true })
            .click();
          await expect(toc).toBeHidden();
          await expect(tocButton).toBeFocused();
          await tocButton.click();
          await expect(toc).toBeVisible();
        });
      }
      const timeline = toc.getByRole('link', { name: 'タイムライン' });
      await expect(timeline).toBeVisible();
      await timeline.click();
      if (useDrawer) await expect(toc).toBeHidden();

      if (viewport.width > 1000) {
        await expect
          .poll(() => detailViewport.evaluate((element) => element.scrollTop))
          .toBeGreaterThan(detailTop);
        expect(await page.evaluate(() => window.scrollY)).toBe(pageTop);
      } else {
        await expect
          .poll(() => page.evaluate(() => window.scrollY))
          .toBeGreaterThan(pageTop);
        await expect(detailViewport).toHaveJSProperty('scrollTop', 0);
      }
    },
  );

  for (const [story, title] of [
    ['as-guest', '参加を申請する'],
    ['as-pending', '承認待ち'],
    ['as-participant', '参加中のセッション'],
  ] as const) {
    test(
      `${story} ${viewport.width}pxで操作カードを1つ表示する`,
      {
        tag: [
          '@case:storybook-pages-session-detail-action-card',
          `@variant:${story}-${viewport.width}`,
          '@binding:main',
        ],
      },
      async ({ page }) => {
        await page.setViewportSize(viewport);
        await openPageStory(page, `pages-sessions-詳細--${story}`);
        const detail = page.getByRole('region', { name: 'セッション詳細' });
        const card = detail.getByRole('region', { name: title, exact: true });
        const aside = detail.getByRole('complementary', {
          name: 'セッションの案内',
        });
        const toc = aside.getByRole('navigation', { name: '目次' });
        const countdown = aside.getByRole('region', { name: '開催日程' });
        const basic = detail.getByRole('heading', {
          name: '基本情報',
          exact: true,
          level: 2,
        });

        await expect(card).toHaveCount(1);
        await expect(card).toBeVisible();
        await expect(detail.locator('footer')).toHaveCount(0);
        const cardBox = await card.boundingBox();
        const basicBox = await basic.boundingBox();
        if (!cardBox || !basicBox)
          throw new Error('操作カードか基本情報がありません');

        if (viewport.width > 1000) {
          await expect(
            aside.getByRole('region', { name: title, exact: true }),
          ).toBeVisible();
          const tocBox = await toc.boundingBox();
          const countdownBox = await countdown.boundingBox();
          if (!tocBox || !countdownBox)
            throw new Error('右の列の案内がありません');
          expect(cardBox.x).toBeGreaterThan(basicBox.x + basicBox.width);
          expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(tocBox.y);
          expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(
            countdownBox.y,
          );
        } else {
          await expect(toc).toBeHidden();
          await expect(countdown).toBeHidden();
          const statsBox = await detail
            .locator('dl')
            .filter({ has: page.getByText('想定時間', { exact: true }) })
            .boundingBox();
          if (!statsBox) throw new Error('数値の行がありません');
          expect(statsBox.y + statsBox.height).toBeLessThanOrEqual(cardBox.y);
          expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(basicBox.y);
        }
      },
    );
  }
}

// 操作は画面下の固定フッターではなく本文のカードにあるので、
// スクロールしたときに下部ナビに隠れずに押せることを確かめる。
test(
  'スマホのセッション詳細では参加申請ボタンが下部ナビに隠れずに押せる',
  {
    tag: [
      '@case:storybook-pages-session-detail-apply-viewport',
      '@variant:guest-apply-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPageStory(page, 'pages-sessions-詳細--as-guest');
    const apply = page
      .getByRole('region', { name: 'セッション詳細' })
      .getByRole('region', { name: '参加を申請する', exact: true })
      .getByRole('button', { name: '参加申請', exact: true });
    const bottomNav = page.getByRole('navigation', {
      name: 'モバイルナビゲーション',
    });
    // ページ全体が scroll-behavior: smooth なので、指定しないとスクロールが動いている途中で位置を測ってしまう。
    await apply.evaluate((element) =>
      element.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    await expect(apply).toBeInViewport({ ratio: 1 });
    const [applyBox, navBox] = await Promise.all([
      apply.boundingBox(),
      bottomNav.boundingBox(),
    ]);
    if (!applyBox || !navBox) {
      throw new Error('参加申請ボタンまたは下部ナビが表示されていません');
    }
    expect(applyBox.y + applyBox.height).toBeLessThanOrEqual(navBox.y);
    expect(
      await apply.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        return element.contains(hit);
      }),
    ).toBe(true);
  },
);

test(
  'ゲストは実認証を開始せずログイン案内を開ける',
  {
    tag: [
      '@case:storybook-pages-session-list-guest-login',
      '@variant:guest-login',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const authRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/auth\/v1|\/rest\/v1/.test(request.url()))
        authRequests.push(request.url());
    });
    await openPageStory(page, 'pages-sessions-一覧--guest');
    await page
      .getByRole('button', { name: 'ログイン / 新規登録', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(authRequests).toEqual([]);
  },
);

test(
  '一覧の取得失敗を全画面で確認できる',
  {
    tag: [
      '@case:session-list-story-error',
      '@variant:scheduled-fetch-error',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openPageStory(page, 'pages-sessions-一覧--failed');
    await expect(page.getByText('一覧を取得できませんでした。')).toBeVisible();
  },
);

test(
  'カレンダー切り替えもStoryのモックで完結する',
  {
    tag: [
      '@case:storybook-session-list-calendar',
      '@variant:mock-calendar',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    const apiRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/sessions/'))
        apiRequests.push(request.url());
    });
    await openPageStory(page, 'pages-sessions-一覧--default');
    await page.getByRole('radio', { name: 'カレンダー表示' }).click();
    const calendar = page.getByRole('region', {
      name: '2026年11月',
      exact: true,
    });
    await expect(
      calendar.getByRole('button', { name: '次の月' }),
    ).toBeVisible();
    const table = calendar.getByRole('table', { name: '2026年11月' });
    await expect(
      table.getByRole('link', { name: /11月1日.*20:00/ }),
    ).toBeVisible();

    const overlaySwitch = calendar.getByRole('switch', {
      name: '出したスケジュールを重ねる',
    });
    await overlaySwitch.press('Space');
    await expect(overlaySwitch).toBeChecked();
    await expect(
      table.getByText('22:00〜24:00 忘れられた図書館', { exact: false }),
    ).toBeVisible();
    expect(apiRequests).toEqual([]);
  },
);

test(
  'ホームのページStoryはホームナビを選択中として表示する',
  {
    tag: [
      '@case:storybook-pages-home-active-link',
      '@variant:home-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openPageStory(page, 'pages-home-ホーム--default');
    await expect(
      page
        .getByRole('navigation', { name: 'メインメニュー' })
        .getByRole('link', { name: 'ホーム', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
  },
);

test(
  'フィードバック詳細の見出しはモックの文字の大きさで表示する',
  {
    tag: [
      '@case:storybook-feedback-detail-typography',
      '@variant:typography-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openPageStory(page, 'pages-feedback-詳細--as-user');
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toHaveCSS('font-size', '32px');
    await expect(title).toHaveCSS('font-weight', '700');
    const comments = page.getByRole('heading', { level: 2, name: 'コメント' });
    await expect(comments).toHaveCSS('font-size', '20px');
    await expect(comments).toHaveCSS('font-weight', '600');
  },
);

// 詳細は未ログインだとログイン案内になるため、ゲストの確認は一覧の Story で行う。
test(
  'フィードバックのゲストStoryは共有ナビも未ログインになる',
  {
    tag: [
      '@case:storybook-feedback-guest-navigation',
      '@variant:guest-navigation-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openPageStory(page, 'pages-feedback-一覧--guest');
    // 未ログインの一覧は開いた時点でログインの案内を出すので、閉じてから共有ナビを見る。
    const prompt = page.getByRole('dialog', { name: 'ログイン / 新規登録' });
    await prompt.getByRole('button', { name: 'あとで', exact: true }).click();
    await expect(prompt).toBeHidden();
    const menu = page.getByRole('complementary', {
      name: 'メインナビゲーション',
    });
    await expect(
      page
        .getByRole('banner')
        .getByRole('button', { name: 'ログイン', exact: true }),
    ).toBeVisible();
    await expect(menu.getByRole('link', { name: 'マイページ' })).toHaveCount(0);
    await expect(menu.getByRole('link', { name: '設定' })).toHaveCount(0);
  },
);

test(
  'フィードバック全画面Storyは実際の検索・カテゴリ・新規投稿を操作できる',
  {
    tag: [
      '@case:storybook-feedback-list-controls',
      '@variant:list-controls-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    const apiRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/feedback/'))
        apiRequests.push(request.url());
    });
    await openPageStory(page, 'pages-feedback-一覧--default');
    const title = page.getByRole('heading', {
      level: 1,
      name: 'みんなのフィードバック',
    });
    await expect(title).toHaveCSS('font-size', '26px');
    await expect(title).toHaveCSS('font-weight', '600');
    const search = page.getByRole('searchbox', {
      name: 'フィードバックを検索',
    });
    const results = page.getByRole('region', {
      name: 'みんなのフィードバック',
      exact: true,
    });
    await search.fill('存在しない固有のフィードバック');
    await expect(results.getByText('0件', { exact: true })).toBeVisible();
    await search.clear();
    const categories = page.getByRole('radiogroup', { name: '種類' });
    const bugCategory = categories.getByRole('radio', { name: /不具合/ });
    await categories.getByText('不具合', { exact: true }).click();
    await expect(bugCategory).toBeChecked();
    await expect(results.getByText('2件', { exact: true })).toBeVisible();
    await expect(
      results.getByRole('button', {
        name: /^(新規投稿|フィードバックを送る)$/,
      }),
    ).toHaveCount(0);
    const postButton = page
      .getByRole('banner')
      .getByRole('button', { name: 'フィードバックを送る', exact: true });
    await postButton.click();
    await expect(
      page.getByRole('dialog', { name: 'フィードバックを送る', exact: true }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(postButton).toBeFocused();
    expect(apiRequests).toEqual([]);
  },
);

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
]) {
  test(
    `セッション一覧はサンプルの見出し・作成導線・面で囲まない区画を保つ ${viewport.width}px`,
    {
      tag: [
        '@case:storybook-session-list-sample-layout',
        `@variant:sample-layout-${viewport.width}`,
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await openPageStory(page, 'pages-sessions-一覧--default');
      const title = page.getByRole('heading', {
        name: 'セッション',
        level: 1,
        exact: true,
      });
      const header = page.locator('header').filter({ has: title });
      await expect(
        header.getByRole('combobox', { name: '各グループ内の並び替え' }),
      ).toBeVisible();
      await expect(
        header.getByRole('radio', { name: 'カレンダー表示' }),
      ).toBeVisible();
      // 作成の入口は一覧の見出しではなくアプリのヘッダーに置く（スマホは右下のメニュー）
      await expect(
        header.getByRole('link', { name: 'セッションを作成', exact: true }),
      ).toHaveCount(0);
      if (viewport.width > 1000) {
        const create = page
          .getByRole('link', { name: 'セッションを作成', exact: true })
          .filter({ visible: true });
        await expect(create).toHaveCount(1);
        await expect(create).toHaveAttribute('href', '/sessions/new');
      }
      const scheduled = page.locator(
        'section[aria-labelledby="scheduled-title"]',
      );
      const unscheduled = page.locator(
        'section[aria-labelledby="unscheduled-title"]',
      );
      // モックどおり、区画は面で囲まず見出しとカードの並びだけで区切る。
      for (const section of [scheduled, unscheduled]) {
        await expect(section.getByRole('heading', { level: 2 })).toBeVisible();
        const surface = await section.evaluate((element) => ({
          background: getComputedStyle(element).backgroundColor,
          shadow: getComputedStyle(element).boxShadow,
        }));
        expect(surface).toEqual({
          background: 'rgba(0, 0, 0, 0)',
          shadow: 'none',
        });
      }
      const cards = scheduled.getByRole('article');
      await expect(cards).toHaveCount(2);
      const first = await cards.nth(0).boundingBox();
      const second = await cards.nth(1).boundingBox();
      if (!first || !second) throw new Error('カードが表示されていません');
      if (viewport.width > 1000) {
        expect(Math.abs(first.y - second.y)).toBeLessThan(2);
        expect(second.x).toBeGreaterThan(first.x);
      } else {
        expect(Math.abs(first.x - second.x)).toBeLessThan(2);
        expect(second.y).toBeGreaterThan(first.y);
      }
      const nextLabel = page.getByText('次の開催', { exact: true });
      const nextCard = cards.filter({ has: nextLabel });
      await expect(nextCard).toHaveCount(1);
      const nextDate = nextCard.getByRole('time');
      const otherDate = cards
        .filter({ hasNot: nextLabel })
        .first()
        .getByRole('time');
      await expect(nextDate).toBeVisible();
      const otherDateBackground = await otherDate.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      );
      await expect(nextDate).not.toHaveCSS(
        'background-color',
        otherDateBackground,
      );

      const action = nextCard.getByText('詳細を見る', { exact: true });
      await action.scrollIntoViewIfNeeded();
      expect(
        await action.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          const hit = document.elementFromPoint(x + width / 2, y + height / 2);
          return (
            hit?.closest('a') === element.closest('article')?.querySelector('a')
          );
        }),
      ).toBe(true);
      const more = scheduled.getByRole('button', {
        name: 'もっと見る',
        exact: true,
      });
      const appearance = await more.evaluate((element) => ({
        background: getComputedStyle(element).backgroundColor,
        border: getComputedStyle(element).borderWidth,
        shadow: getComputedStyle(element).boxShadow,
      }));
      expect(appearance).toEqual({
        background: 'rgba(0, 0, 0, 0)',
        border: '0px',
        shadow: 'none',
      });
      await more.click();
      await expect(cards).toHaveCount(3);
      await expect(unscheduled.getByRole('article')).toHaveCount(2);
      await expect(
        scheduled.getByRole('button', { name: 'もっと見る', exact: true }),
      ).toHaveCount(0);
    },
  );
}

test(
  'セッション一覧の絞り込みと展開は左列の件数と一致する',
  {
    tag: [
      '@case:storybook-session-list-group-filter',
      '@variant:group-filter',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openPageStory(page, 'pages-sessions-一覧--default');
    const filters = page.getByRole('region', { name: '表示の切り替え' });
    const groups = filters.getByRole('radiogroup', { name: '表示の切り替え' });
    await groups.getByText('日程調整', { exact: true }).click();
    await expect(
      groups.getByRole('radio', { name: /^日程調整\s*1件$/ }),
    ).toBeChecked();
    await expect(page.getByRole('region', { name: '参加予定' })).toHaveCount(0);
    const region = page.getByRole('region', {
      name: '日程調整・募集中',
      exact: true,
    });
    const toggle = region.getByRole('button', { name: '日程調整・募集中' });
    await expect(toggle).toHaveAccessibleDescription('1件');
    const card = region.getByRole('link', {
      name: '雨音のアトリエ',
      exact: true,
    });
    await expect(card).toBeVisible();
    await expect(region.getByRole('link')).toHaveCount(1);
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(card).toBeHidden();
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(card).toBeVisible();
  },
);
