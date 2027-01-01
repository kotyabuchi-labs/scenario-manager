import { expect, test } from '@playwright/test';

import { finishMockActions, pauseMockActions } from './pauseMockActions';
import { expectStarsUnchangedByPointer } from './readOnlyStars';

import type { Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const mobile = { width: 390, height: 844 };

const openStory = async (
  page: Page,
  id: string,
  viewport: { width: number; height: number } = desktop,
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('#storybook-root')).not.toBeEmpty({
    timeout: 30_000,
  });
};

const section = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });

test(
  'シナリオ詳細の見出しで、募集の作成・編集・配布ページへ進み、お気に入り・プレイ済みを切り替えられる',
  {
    tag: [
      '@case:storybook-scenario-detail-actions',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--default');

    await expect(
      page.getByRole('link', { name: 'このシナリオで募集する', exact: true }),
    ).toHaveAttribute(
      'href',
      '/sessions/new?scenarioId=01ARZ3NDEKTSV4RRFFQ69G5FAV',
    );
    const distribution = page.getByRole('link', {
      name: '配布ページを開く',
      exact: true,
    });
    await expect(distribution).toHaveAttribute(
      'href',
      'https://example.com/scenarios/umibe',
    );
    await expect(distribution).toHaveAttribute('target', '_blank');

    for (const name of ['お気に入り', 'プレイ済み']) {
      const toggle = page.getByRole('button', {
        name,
        exact: true,
        pressed: false,
      });
      const pressed = page.getByRole('button', {
        name,
        exact: true,
        pressed: true,
      });
      await toggle.click();
      await expect(pressed).toHaveAttribute('aria-busy', 'false');
      await pressed.click();
      await expect(toggle).toHaveAttribute('aria-busy', 'false');
    }

    await expect(
      page.getByRole('link', { name: '編集', exact: true }),
    ).toHaveCount(0);
    await openStory(page, 'pages-scenarios-詳細--editable');
    await expect(
      page.getByRole('link', { name: '編集', exact: true }),
    ).toHaveAttribute('href', '/scenarios/01ARZ3NDEKTSV4RRFFQ69G5FAV/edit');
  },
);

test(
  'シナリオ詳細のレビューを並べ替え、ネタバレを開き、投稿者のページへ進める',
  {
    tag: [
      '@case:storybook-scenario-detail-reviews',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--default');
    const reviews = section(page, 'レビュー');
    const cards = reviews.getByRole('article');

    await expect(cards.first()).toContainText('レン');
    await expect(
      cards.first().getByRole('link', { name: 'レン', exact: true }),
    ).toHaveAttribute('href', '/users/@ren');
    // このシナリオのページなので、レビューからシナリオへのリンクは出さない
    await expect(reviews.locator('a[href^="/scenarios/"]')).toHaveCount(0);

    await expectStarsUnchangedByPointer(
      cards.first().getByRole('img', { name: '評価 5 / 5', exact: true }),
    );

    await reviews.getByRole('combobox', { name: 'コメントの並び順' }).click();
    await page
      .locator('[data-scope="select"][data-part="item"]')
      .filter({ hasText: '低評価順' })
      .click();
    await expect(cards.first()).toContainText('もふもふ');

    const spoiler = '終盤の選択肢の分岐が特に好みでした。';
    await expect(reviews.getByText(spoiler)).toHaveCount(0);
    await cards
      .first()
      .getByRole('button', { name: '表示する', exact: true })
      .click();
    await expect(reviews.getByText(spoiler)).toBeFocused();
  },
);

test(
  'シナリオのレビューの続きを読み込み、失敗してももう一度読み込める',
  {
    tag: [
      '@case:storybook-scenario-review-load-more',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    // 失敗する Story の読み込み中は短く、混んでいると見逃すので、読み込みが終わらない Story で確かめる
    await openStory(
      page,
      'pages-scenarios-詳細-components-reviewsection--loading-more',
    );
    const cards = page.getByRole('article');
    const loading = page.getByRole('button', { name: /読み込み中/ });
    await expect(loading).toBeDisabled();
    await expect(cards).toHaveCount(10);

    // この Story は、開くと「もっと見る」を1回押し、その読み込みだけが失敗する
    await openStory(
      page,
      'pages-scenarios-詳細-components-reviewsection--load-more-failed',
    );
    await expect(page.getByRole('alert')).toContainText(
      'レビューを読み込めませんでした',
    );
    await expect(cards).toHaveCount(10);

    await page
      .getByRole('button', { name: 'もう一度読み込む', exact: true })
      .click();
    await expect(cards).toHaveCount(18);
    // 押したボタンが消えるので、足された最初のレビューへフォーカスが移る
    await expect(cards.nth(10)).toBeFocused();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'もっと見る', exact: true }),
    ).toHaveCount(0);
  },
);

test(
  'シナリオ詳細の関連セッションとプレイ動画から、それぞれのページへ進める',
  {
    tag: [
      '@case:storybook-scenario-detail-related',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--default');
    await expect(
      section(page, '関連セッション').getByRole('link', {
        name: /週末しっとり卓/,
      }),
    ).toHaveAttribute('href', '/sessions/gs_02');

    const videos = section(page, 'プレイ動画');
    const spoilerVideo = videos.getByRole('listitem').first();
    const thumbnail = spoilerVideo.getByRole('link', {
      name: /^【CoC】深海より還る声 前編を開く/,
    });
    await expect(thumbnail).toHaveCount(0);
    await spoilerVideo.getByRole('button', { name: /^ネタバレ表示（/ }).click();
    await expect(thumbnail).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    );
    await expect(thumbnail).toHaveAttribute('target', '_blank');

    const title = spoilerVideo.getByRole('link', {
      name: /^【CoC】深海より還る声 前編（/,
    });
    await expect(title).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    );
    await expect(title).toHaveAttribute('target', '_blank');
    await expect(
      spoilerVideo.getByRole('link', { name: 'はるか', exact: true }),
    ).toHaveAttribute('href', '/users/@haruka');
  },
);

test(
  'シナリオ詳細の目次の項目は節へのリンクで、押すと今いる節になる',
  {
    tag: [
      '@case:storybook-scenario-detail-toc-link',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--default');
    const item = page
      .getByRole('navigation', { name: '目次', exact: true })
      .getByRole('link', { name: '関連セッション' });
    await expect(item).toHaveAttribute('href', '#sessions');
    await item.click();
    await expect(item).toHaveAttribute('aria-current', 'location');
  },
);

test(
  'スマホのシナリオ詳細は目次のダイアログから節へ移ると、ダイアログが閉じる',
  {
    tag: [
      '@case:storybook-scenario-detail-toc-link-mobile',
      '@variant:mobile-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--mobile', mobile);
    const open = page
      .getByRole('button', { name: '目次', exact: true })
      .filter({ visible: true });
    const toc = page.getByRole('dialog', { name: '目次' });
    const item = toc.getByRole('link', { name: '関連セッション' });
    await open.click();
    await expect(item).toHaveAttribute('href', '#sessions');
    await item.click();
    await expect(toc).toBeHidden();
    await open.click();
    await expect(item).toHaveAttribute('aria-current', 'location');
  },
);

test(
  '関連セッションが無いシナリオ詳細は、そのシナリオを選んだセッションの作成へ案内する',
  {
    tag: [
      '@case:storybook-scenario-detail-no-sessions',
      '@variant:member-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--no-sessions');
    await expect(
      section(page, '関連セッション').getByRole('link', {
        name: 'セッションを作成する',
        exact: true,
      }),
    ).toHaveAttribute(
      'href',
      '/sessions/new?scenarioId=01ARZ3NDEKTSV4RRFFQ69G5FAV',
    );
  },
);

test(
  '未ログインで募集・セッションの作成を押すと、ログインを案内するダイアログが開く',
  {
    tag: [
      '@case:storybook-scenario-detail-guest-create',
      '@variant:guest-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-詳細--no-sessions-logged-out');
    const dialog = page.getByRole('dialog');
    for (const name of ['このシナリオで募集する', 'セッションを作成する']) {
      await page.getByRole('link', { name, exact: true }).click();
      await expect(dialog).toContainText(
        'セッションを作成するにはログインが必要です。',
      );
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  },
);

test(
  'ユーザー詳細の書いたレビューからシナリオへ進み、ネタバレを開ける',
  {
    tag: [
      '@case:storybook-user-detail-reviews',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-users-詳細--own-profile');
    const reviews = section(page, '書いたレビュー');
    const card = reviews
      .getByRole('article')
      .filter({ hasText: '深海より還る声' });
    await expect(
      card.getByRole('link', { name: '深海より還る声', exact: true }),
    ).toHaveAttribute('href', '/scenarios/scenario-deep-sea');
    // 書いた人のページなので、投稿者へのリンクと、レビューを隠す操作は出さない
    await expect(reviews.locator('a[href^="/users/"]')).toHaveCount(0);
    await expect(
      reviews.getByRole('button', { name: /レビューを(非表示|再表示)$/ }),
    ).toHaveCount(0);

    await expectStarsUnchangedByPointer(
      card.getByRole('img', { name: '評価 4 / 5', exact: true }),
    );

    const spoiler = /^終盤のラジオの演出は/;
    await expect(card.getByText(spoiler)).toHaveCount(0);
    await card.getByRole('button', { name: '表示する', exact: true }).click();
    await expect(card.getByText(spoiler)).toBeFocused();
  },
);

test(
  'シナリオ詳細で読み込めなかった節を、「再試行」で取り直せる',
  {
    tag: [
      '@case:storybook-scenario-detail-section-retry',
      '@variant:desktop-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const sections = [
      { name: '関連セッション', recovered: '週末しっとり卓' },
      { name: 'レビュー', recovered: '件' },
      { name: 'プレイ動画', recovered: '登録: ' },
    ];
    for (const { name, recovered } of sections) {
      await test.step(name, async () => {
        await openStory(page, 'pages-scenarios-詳細--sections-load-failed');
        const failed = section(page, name);
        const status = failed.getByRole('status');
        const retry = failed.getByRole('button', {
          name: '再試行',
          exact: true,
        });
        const message = `${name}を読み込めませんでした`;
        await expect(status).toHaveText(message);

        await pauseMockActions(page);
        await retry.click();
        await expect(status).toHaveText('読み込んでいます');
        await finishMockActions(page);
        await expect(status).toHaveText(message);

        await retry.click();
        await expect(failed).toContainText(recovered);
        await expect(retry).toHaveCount(0);
        await expect(
          failed.getByRole('heading', { name, exact: true }),
        ).toBeFocused();
      });
    }
  },
);
