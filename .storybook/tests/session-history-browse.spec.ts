import { expect, test } from '@playwright/test';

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

const historyStory = (name: string) => `pages-sessions-履歴--${name}`;
const compactStory = (name: string) =>
  `pages-sessions-履歴の詳細-components-historycompactlist--${name}`;

const firstId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

/** 表示中の要素だけを対象にする（PC 用とスマホ用が両方 DOM にある）。 */
const visibleButton = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).filter({ visible: true });

test(
  '参加履歴の一覧で行のリンク・並び替え・再試行・条件クリア・続きの読み込みができる',
  {
    tag: [
      '@case:storybook-session-history-browse-list',
      '@variant:default-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('行は詳細へのリンクで、並び替えを選べる', async () => {
      await openStory(page, historyStory('default'));
      await expect(
        page.getByRole('link', { name: /廃線ラストトレイン卓/ }),
      ).toHaveAttribute('href', new RegExp(`/sessions/history/${firstId}`));
      const rows = page.locator('a[href^="/sessions/history/01"]');
      await expect(rows.first()).toContainText('廃線ラストトレイン卓');
      const oldest = page.getByRole('radio', { name: '古い順' });
      await oldest.click();
      await expect(oldest).toBeChecked();
      await expect(rows.first()).toContainText('真夜中の観測会');
    });

    await test.step('まとめの取得に失敗しても、再試行で表示できる', async () => {
      await openStory(page, historyStory('overview-retry-succeeds'));
      await visibleButton(page, /再試行/).click();
      await expect(
        page.getByRole('region', { name: '今年のまとめ' }),
      ).toContainText('今年遊んだセッション');
      await expect(visibleButton(page, /再試行/)).toHaveCount(0);
    });

    await test.step('一覧の取得に失敗しても、再試行で表示できる', async () => {
      await openStory(page, historyStory('retry-succeeds'));
      await page
        .getByRole('alert')
        .filter({ hasText: '参加履歴の一覧を取得できませんでした' })
        .getByRole('button', { name: /再試行/ })
        .click();
      await expect(
        page.getByRole('link', { name: /廃線ラストトレイン卓/ }),
      ).toBeVisible();
    });

    await test.step('条件に合わないときは、条件クリアで一覧が戻る', async () => {
      await openStory(page, historyStory('no-matching-sessions'));
      await expect(
        page.getByRole('heading', { name: '条件に合うセッションはありません' }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: '条件をクリア', exact: true })
        .last()
        .click();
      await expect(
        page.getByRole('link', { name: /廃線ラストトレイン卓/ }),
      ).toBeVisible();
    });

    await test.step('「もっと見る」で続きを読み込む', async () => {
      await openStory(page, historyStory('paged'));
      const last = page.getByRole('link', { name: /真夜中の観測会/ });
      await expect(last).toHaveCount(0);
      await page.getByRole('button', { name: 'もっと見る' }).click();
      await expect(last).toBeVisible();
    });
  },
);

test(
  'スマホの参加履歴で絞り込みのシートを開いて操作できる',
  {
    tag: [
      '@case:storybook-session-history-browse-sheet',
      '@variant:mobile-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, historyStory('filtered'), mobile);
    const trigger = visibleButton(page, /絞り込み/);
    const sheet = page.getByRole('dialog', { name: '絞り込み' });

    await test.step('「絞り込み」で開き、Escで閉じる', async () => {
      await trigger.click();
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
    });

    await test.step('シートに過去のセッションへのリンクがある', async () => {
      await trigger.click();
      await expect(
        sheet.getByRole('link', { name: '過去のセッション', exact: true }),
      ).toHaveAttribute('href', '/sessions/history');
    });

    await test.step('シートの「条件をクリア」で絞り込みを外す', async () => {
      const clear = sheet.getByRole('button', { name: /クリア/ });
      await clear.click();
      await expect(clear).toHaveCount(0);
    });

    await test.step('件数のボタンでシートを閉じる', async () => {
      await sheet.getByRole('button', { name: /件を表示/ }).click();
      await expect(sheet).toBeHidden();
    });
  },
);

test(
  '詳細の横の参加履歴の一覧で行・再試行・絞り込み・続きの読み込みを操作できる',
  {
    tag: [
      '@case:storybook-session-history-browse-compact',
      '@variant:compact-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await test.step('行は詳細へのリンクになる', async () => {
      await openStory(page, compactStory('default'));
      await expect(
        page.getByRole('link', { name: /雨音の図書館/ }),
      ).toHaveAttribute('href', /\/sessions\/history\/library/);
    });

    await test.step('一覧の取得に失敗しても、再試行で表示できる', async () => {
      await openStory(page, compactStory('retry-succeeds'));
      await page.getByRole('button', { name: /再試行/ }).click();
      await expect(
        page.getByRole('link', { name: /雨音の図書館/ }),
      ).toBeVisible();
    });

    await test.step('「もっと見る」で続きを読み込む', async () => {
      await openStory(page, compactStory('paged'));
      const next = page.getByRole('link', { name: /雨音の図書館/ });
      await expect(next).toHaveCount(0);
      await page.getByRole('button', { name: 'もっと見る' }).click();
      await expect(next).toBeVisible();
    });

    await test.step('絞り込みのシートでリンクと条件クリアを使い、件数のボタンで閉じる', async () => {
      await openStory(page, compactStory('filtered'));
      await visibleButton(page, /絞り込み/).click();
      const sheet = page.getByRole('dialog', { name: '絞り込み' });
      await expect(
        sheet.getByRole('link', { name: '過去のセッション', exact: true }),
      ).toHaveAttribute('href', '/sessions/history');
      const clear = sheet.getByRole('button', { name: /クリア/ });
      await clear.click();
      await expect(clear).toHaveCount(0);
      await sheet.getByRole('button', { name: /件を表示/ }).click();
      await expect(sheet).toBeHidden();
    });
  },
);

test(
  'シナリオ一覧のカードのリンクは、行き先を変えずに押せる',
  {
    tag: [
      '@case:storybook-scenarios-list-press',
      '@variant:default-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-scenarios-一覧--default');
    const link = page
      .locator('a[href^="/scenarios/scenario-"]')
      .filter({ visible: true })
      .first();
    const href = await link.getAttribute('href');
    // Story の中では画面を移れないので、押したリンクの行き先を読む
    const pressed = page.evaluate(
      () =>
        new Promise<string | null>((resolve) =>
          window.addEventListener(
            'click',
            (event) => {
              event.preventDefault();
              const { target } = event;
              resolve(
                target instanceof Element
                  ? (target.closest('a')?.getAttribute('href') ?? null)
                  : null,
              );
            },
            { once: true, capture: true },
          ),
        ),
    );
    await link.click();
    expect(await pressed).toBe(href);
  },
);

// CIの変更影響分析と部分選択を実測するための実験用コメント。
