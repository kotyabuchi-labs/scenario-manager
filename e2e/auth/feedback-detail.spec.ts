import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { FeedbackDetailPage } from '../pages/feedback-detail-page';
import { FeedbackPage } from '../pages/feedback-page';

/**
 * フィードバック詳細ページのE2Eテスト（認証必須）
 */
test.describe('フィードバック詳細', () => {
  let detailPage: FeedbackDetailPage;
  let selectedTitle: string;

  test.beforeEach(async ({ page }) => {
    // 一覧から最初のカードをクリックして詳細に遷移
    const listPage = new FeedbackPage(page);
    await listPage.goto();
    await expect(listPage.resultCount).toBeVisible();

    const card = listPage.getCardLink();
    await expect(card).toBeVisible();
    selectedTitle = (await card.innerText()).trim();
    expect(selectedTitle).not.toBe('');
    await listPage.clickCard(0);

    detailPage = new FeedbackDetailPage(page);
  });

  test(
    '戻るボタンが表示される',
    {
      tag: [
        '@case:legacy-feedback-detail-shell',
        '@variant:back-visible',
        '@binding:main',
      ],
    },
    async () => {
      await expect(detailPage.backLink).toHaveCount(1);
      await expect(detailPage.backLink).toBeVisible();
    },
  );

  test(
    'タイトルが表示される',
    {
      tag: [
        '@case:legacy-feedback-detail-header',
        '@variant:title',
        '@binding:main',
      ],
    },
    async () => {
      await expect(detailPage.heading).toBeVisible();
      await expect(detailPage.heading).toHaveText(selectedTitle);
    },
  );

  test(
    '投票ボタンが表示される',
    {
      tag: [
        '@case:legacy-feedback-detail-header',
        '@variant:vote-button',
        '@binding:main',
      ],
    },
    async () => {
      await expect(detailPage.voteButton).toBeVisible();
    },
  );

  test(
    '投票数が0以上の数値で表示される',
    {
      tag: [
        '@case:legacy-feedback-detail-header',
        '@variant:vote-count',
        '@binding:main',
      ],
    },
    async () => {
      await expect(detailPage.voteCount).toBeVisible();
      await expect(detailPage.voteCount).toHaveText(/^\d+$/);
      const count = await detailPage.getVoteCountValue();
      expect(count).toBeGreaterThanOrEqual(0);
    },
  );

  test(
    'コメント入力フォームが表示される',
    {
      tag: [
        '@case:legacy-feedback-detail-comment',
        '@variant:comment-input',
        '@binding:main',
      ],
    },
    async () => {
      await expect(detailPage.commentInput).toBeVisible();
    },
  );

  test(
    '戻るボタンで一覧に戻れる',
    {
      tag: [
        '@case:legacy-feedback-detail-shell',
        '@variant:back-navigation',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await detailPage.backLink.click();
      await expect(page).toHaveURL(/\/feedback$/);
    },
  );

  test(
    'アクセシビリティ違反がない',
    {
      tag: [
        '@case:legacy-feedback-detail-shell',
        '@variant:accessibility',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await expect(detailPage.heading).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('header')
        .include('main')
        .disableRules(['color-contrast'])
        .analyze();
      expect(results.violations).toEqual([]);
    },
  );
});

test.describe('フィードバック一覧の投票', () => {
  let listPage: FeedbackPage;

  test.beforeEach(async ({ page }) => {
    listPage = new FeedbackPage(page);
    await listPage.goto();

    const count = await listPage.feedbackCards.count();
    if (count === 0) {
      test.skip();
    }
  });

  test(
    '一覧カードに投票ボタンが表示される',
    {
      tag: [
        '@case:legacy-feedback-list-vote-button',
        '@variant:list-vote-button-visible',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      const listPage = new FeedbackPage(page);
      await listPage.goto();
      await expect(listPage.resultCount).toBeVisible();

      const link = listPage.getCardLinkForLegacySeed();
      await expect(link).toBeVisible();
      const card = listPage.feedbackCards.filter({
        has: page.getByRole('link', {
          name: await link.innerText(),
          exact: true,
        }),
      });
      await expect(card.getByRole('button', { name: /投票/ })).toBeVisible();
    },
  );

  test('一覧で投票→取り消ししてもカウントが負にならない', async ({ page }) => {
    const voteButton = listPage.getVoteButton(0);
    const voteCount = listPage.getVoteCount(0);

    const initialCount = Number.parseInt(
      (await voteCount.textContent()) ?? '0',
      10,
    );

    // 投票or取り消し
    await voteButton.click();

    // 少し待ってから確認
    await page.waitForTimeout(500);

    const afterCount = Number.parseInt(
      (await voteCount.textContent()) ?? '0',
      10,
    );
    expect(afterCount).toBeGreaterThanOrEqual(0);

    // 元に戻す
    await voteButton.click();
    await page.waitForTimeout(500);

    const restoredCount = Number.parseInt(
      (await voteCount.textContent()) ?? '0',
      10,
    );
    expect(restoredCount).toBe(initialCount);
  });
});
