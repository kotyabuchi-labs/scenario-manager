import { expect, test } from '@playwright/test';

import {
  authorFeedback,
  exampleFeedback,
} from '../../src/app/(main)/feedback/__mocks__/feedbackMocks';
import { finishMockActions, pauseMockActions } from './pauseMockActions';

import type { Locator, Page } from '@playwright/test';

const desktop = { width: 1920, height: 1080 };
const smartphone = { width: 390, height: 844 };

const openStory = async (
  page: Page,
  id: string,
  viewport: { width: number; height: number } = desktop,
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

/** 見えない input の上に見た目の部品が重なるので、ラベルを押して選ぶ。 */
const pickCategory = async (scope: Locator, label: string) => {
  await scope
    .getByRole('radiogroup', { name: '種類', exact: true })
    .locator('label')
    .filter({ hasText: label })
    .click();
  await expect(
    scope.getByRole('radio', { name: new RegExp(`^${label}`) }),
  ).toBeChecked();
};

const turnOnMineOnly = async (scope: Locator) => {
  await scope.locator('label').filter({ hasText: '自分の投稿だけ' }).click();
  await expect(
    scope.getByRole('switch', { name: '自分の投稿だけ', exact: true }),
  ).toBeChecked();
};

/** 一覧の見出しの右に出る件数の読み上げ（aria-live）。 */
const listCount = (page: Page) =>
  page
    .getByRole('main')
    .locator('[aria-live="polite"]')
    .getByText(/^\d+件$/);

test(
  'フィードバック一覧で並び替え・検索・絞り込み・投票を操作でき、カードが詳細へのリンクになる',
  {
    tag: [
      '@case:storybook-feedback-list-operations',
      '@variant:list-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-feedback-一覧--default');
    const cards = page.getByTestId('feedback-card');
    await expect(cards).toHaveCount(5, { timeout: 15_000 });
    await expect(listCount(page)).toHaveText('5件');

    await test.step('カードの見出しは詳細へのリンク', async () => {
      await expect(
        cards.first().getByRole('link', { name: exampleFeedback.title }),
      ).toHaveAttribute('href', `/feedback/${exampleFeedback.feedbackId}`);
    });

    await test.step('投票ボタンを押すと投票済みになり票が1増える', async () => {
      const vote = cards
        .first()
        .getByRole('button', { name: '投票する', exact: true });
      await expect(vote).toHaveAttribute('aria-pressed', 'false');
      await expect(vote).toHaveText(String(exampleFeedback.voteCount));
      // Story では、投票済みの表示は送信中だけ出る
      await pauseMockActions(page);
      await vote.click();
      await expect(vote).toHaveAttribute('aria-pressed', 'true');
      await expect(vote).toHaveText(String(exampleFeedback.voteCount + 1));
      await finishMockActions(page);
    });

    await test.step('並び替えを新着順にすると、いちばん新しい投稿が先頭になる', async () => {
      const sort = page.getByRole('radiogroup', {
        name: '並び替え',
        exact: true,
      });
      await sort.getByRole('radio', { name: '新着順', exact: true }).click();
      await expect(
        sort.getByRole('radio', { name: '新着順', exact: true }),
      ).toBeChecked();
      await expect(cards.first().getByRole('heading', { level: 2 })).toHaveText(
        authorFeedback.title,
      );
    });

    await test.step('検索欄の虫眼鏡を押すと入力欄へフォーカスが移り、Enter で一覧が絞られる', async () => {
      const search = page.getByRole('searchbox', {
        name: 'フィードバックを検索',
        exact: true,
      });
      await search.locator('xpath=..').click({ position: { x: 8, y: 8 } });
      await expect(search).toBeFocused();
      await search.fill('ダークモード');
      await search.press('Enter');
      await expect(listCount(page)).toHaveText('1件');
      await expect(cards).toHaveCount(1);
      // 「×」は文字を消すだけで、Enter を押すまで一覧は変わらない
      await page
        .getByRole('button', { name: '検索欄をクリア', exact: true })
        .click();
      await expect(search).toHaveValue('');
      await expect(search).toBeFocused();
      await expect(listCount(page)).toHaveText('1件');
      await search.press('Enter');
      await expect(listCount(page)).toHaveText('5件');
    });

    const filters = page.getByRole('region', { name: '絞り込み', exact: true });

    await test.step('絞り込みの種類と「自分の投稿だけ」で一覧が絞られる', async () => {
      await pickCategory(filters, '不具合');
      await expect(listCount(page)).toHaveText('2件');
      await pickCategory(filters, '機能要望');
      await expect(listCount(page)).toHaveText('2件');
      await turnOnMineOnly(filters);
      await expect(listCount(page)).toHaveText('1件');
      await expect(cards.first().getByRole('heading', { level: 2 })).toHaveText(
        authorFeedback.title,
      );
    });

    await test.step('「条件をクリア」で絞り込みが外れ、ボタンが消える', async () => {
      const clear = filters.getByRole('button', {
        name: '条件をクリア',
        exact: true,
      });
      await clear.click();
      await expect(listCount(page)).toHaveText('5件');
      await expect(
        filters.getByRole('radio', { name: /^すべて/ }),
      ).toBeChecked();
      await expect(
        filters.getByRole('switch', { name: '自分の投稿だけ', exact: true }),
      ).not.toBeChecked();
      await expect(clear).toBeHidden();
    });
  },
);

test(
  'フィードバック一覧の取得に失敗したら再試行で一覧を出し、「もっと見る」で続きを読み込む',
  {
    tag: [
      '@case:storybook-feedback-list-retry-load-more',
      '@variant:retry-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-feedback-一覧--recovers-on-retry');
    const cards = page.getByTestId('feedback-card');
    const alert = page
      .getByRole('alert')
      .filter({ hasText: '一覧を取得できませんでした' });

    await test.step('再試行を押すと一覧が出る', async () => {
      await expect(alert).toBeVisible({ timeout: 15_000 });
      await alert.getByRole('button', { name: '再試行', exact: true }).click();
      await expect(cards).toHaveCount(20, { timeout: 15_000 });
      await expect(alert).toBeHidden();
    });

    await test.step('「もっと見る」で残りの投稿を読み込む', async () => {
      await page
        .getByRole('button', { name: 'もっと見る', exact: true })
        .click();
      await expect(cards).toHaveCount(25, { timeout: 15_000 });
      await expect(
        page.getByRole('button', { name: 'もっと見る', exact: true }),
      ).toHaveCount(0);
    });
  },
);

test(
  '条件に合う投稿が無いとき、一覧の「フィードバックを送る」から投稿の画面を開ける',
  {
    tag: [
      '@case:storybook-feedback-list-empty-post',
      '@variant:empty-1920',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-feedback-一覧--empty');
    const name = 'フィードバックを送る';
    const dialog = page.getByRole('dialog', { name, exact: true });
    await page
      .getByRole('region', { name: 'みんなのフィードバック', exact: true })
      .getByRole('button', { name, exact: true })
      .click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  },
);

test(
  'スマホのフィードバック一覧で絞り込みのシートを開き、条件を変えてから一覧に戻れる',
  {
    tag: [
      '@case:storybook-feedback-list-filter-sheet',
      '@variant:sheet-390',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    await openStory(page, 'pages-feedback-一覧--mobile', smartphone);
    const cards = page.getByTestId('feedback-card');
    await expect(cards).toHaveCount(5, { timeout: 15_000 });
    const trigger = page.getByRole('button', { name: '絞り込み', exact: true });
    const sheet = page.getByRole('dialog', { name: '絞り込み', exact: true });

    await test.step('Escapeでシートが閉じる', async () => {
      await trigger.click();
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    await test.step('種類と「自分の投稿だけ」を変えると件数の表示が変わり、クリアで戻る', async () => {
      await trigger.click();
      await expect(sheet).toBeVisible();
      await pickCategory(sheet, '機能要望');
      await expect(
        sheet.getByRole('button', { name: '2件を表示', exact: true }),
      ).toBeVisible();
      await turnOnMineOnly(sheet);
      await expect(
        sheet.getByRole('button', { name: '1件を表示', exact: true }),
      ).toBeVisible();
      await sheet
        .getByRole('button', { name: '条件をクリア', exact: true })
        .click();
      await expect(
        sheet.getByRole('button', { name: '5件を表示', exact: true }),
      ).toBeVisible();
      await expect(sheet.getByRole('radio', { name: /^すべて/ })).toBeChecked();
    });

    await test.step('件数のボタンでシートを閉じ、選んだ条件の一覧に戻る', async () => {
      await pickCategory(sheet, '不具合');
      await sheet
        .getByRole('button', { name: '2件を表示', exact: true })
        .click();
      await expect(sheet).toBeHidden();
      await expect(cards).toHaveCount(2);
    });
  },
);

test(
  '投票ボタンの押せる範囲は、一覧でも詳細でも幅・高さとも44px以上',
  {
    tag: [
      '@case:storybook-feedback-vote-target-size',
      '@variant:vote-target-size',
      '@binding:main',
    ],
  },
  async ({ page }) => {
    const stories = [
      { id: 'pages-feedback-一覧--default', viewport: desktop },
      { id: 'pages-feedback-一覧--mobile', viewport: smartphone },
      { id: 'pages-feedback-詳細--as-user', viewport: desktop },
      { id: 'pages-feedback-詳細--mobile', viewport: smartphone },
    ];
    for (const { id, viewport } of stories) {
      await test.step(`${id}（幅${viewport.width}px）`, async () => {
        await openStory(page, id, viewport);
        const vote = page
          .getByRole('button', { name: '投票する', exact: true })
          .first();
        await expect(vote).toBeVisible({ timeout: 15_000 });
        const box = await vote.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
      });
    }
  },
);
