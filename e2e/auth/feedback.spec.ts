import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { FeedbackPage } from '../pages/feedback-page';

/**
 * フィードバック一覧ページのE2Eテスト（認証必須）
 */
test.describe('フィードバック一覧', () => {
  let feedbackPage: FeedbackPage;

  test.beforeEach(async ({ page }) => {
    feedbackPage = new FeedbackPage(page);
    await feedbackPage.goto();
  });

  test('ページヘッダーが表示される', async () => {
    await expect(feedbackPage.heading).toBeVisible();
  });

  test('検索入力が表示される', async () => {
    await expect(feedbackPage.searchInput).toBeVisible();
  });

  test(
    'フィードバック投稿の入口が表示される',
    {
      tag: [
        '@case:redesign-feedback-list',
        '@variant:post-entry',
        '@binding:main',
      ],
    },
    async ({ isMobile }) => {
      if (isMobile) {
        const menu = await feedbackPage.openQuickActions();
        await expect(
          menu.getByRole('button', { name: 'フィードバック', exact: true }),
        ).toBeVisible();
      } else {
        await expect(feedbackPage.newPostButton).toBeVisible();
      }
    },
  );

  test(
    '投稿モーダルを開いて種類のタイルを選べる',
    {
      tag: [
        '@case:feedback-post-category-selection',
        '@variant:category-selection',
        '@binding:main',
      ],
    },
    async () => {
      await feedbackPage.openPostDialog();

      const dialog = feedbackPage.postDialog;
      await expect(dialog).toBeVisible();
      const categories = dialog.getByRole('radiogroup', { name: '種類' });
      await expect(categories.getByRole('radio')).toHaveCount(4);
      await categories.getByText('画面・操作性', { exact: true }).click();
      await expect(
        categories.getByRole('radio', { name: '画面・操作性' }),
      ).toBeChecked();
      await expect(
        categories.getByRole('radio', { name: '機能要望' }),
      ).not.toBeChecked();
    },
  );

  test(
    '投稿モーダルの必須欄を空で送ると検証メッセージが表示される',
    {
      tag: [
        '@case:redesign-feedback-list',
        '@variant:post-validation',
        '@binding:main',
      ],
    },
    async () => {
      await feedbackPage.openPostDialog();

      const dialog = feedbackPage.postDialog;
      await dialog.getByRole('button', { name: '送信する' }).click();
      await expect(
        dialog.getByText('タイトルを入力してください'),
      ).toBeVisible();
      await expect(dialog.getByText('詳細を入力してください')).toBeVisible();
    },
  );

  test(
    'どの種類でもスクリーンショットを選び、プレビューから外せる',
    {
      tag: [
        '@case:redesign-feedback-list',
        '@variant:post-screenshot',
        '@binding:main',
      ],
    },
    async () => {
      await feedbackPage.openPostDialog();

      const dialog = feedbackPage.postDialog;
      const categories = dialog.getByRole('radiogroup', { name: '種類' });
      const attach = dialog.getByRole('button', {
        name: 'スクリーンショットを添付',
      });

      await expect(
        categories.getByRole('radio', { name: '機能要望' }),
      ).toBeChecked();
      // 種類を切り替えても添付欄の有無で下の欄が動かないよう、どの種類でも出す。
      await expect(attach).toBeVisible();
      for (const category of ['画面・操作性', 'その他', '不具合']) {
        await categories.getByText(category, { exact: true }).click();
        await expect(attach).toBeVisible();
      }

      await dialog.locator('input[type="file"]').setInputFiles({
        name: 'screenshot.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC',
          'base64',
        ),
      });

      const preview = dialog.getByRole('img', {
        name: '添付するスクリーンショット',
      });
      await expect(preview).toBeVisible();
      await dialog
        .getByRole('button', { name: 'スクリーンショットを外す' })
        .click();
      await expect(preview).toHaveCount(0);
      await expect(attach).toBeVisible();
    },
  );

  test('フィードバック件数が表示される', async () => {
    await expect(feedbackPage.resultCount).toBeVisible();
  });

  test(
    'フィードバックカードが表示される',
    {
      tag: ['@case:redesign-feedback-list', '@variant:cards', '@binding:main'],
    },
    async () => {
      await expect(feedbackPage.resultCount).toBeVisible();
      // データがある場合のみ
      const count = await feedbackPage.feedbackCards.count();
      if (count > 0) {
        await expect(feedbackPage.feedbackCards.first()).toBeVisible();
      }
    },
  );

  test(
    'カードをクリックすると詳細ページに遷移する',
    {
      tag: [
        '@case:legacy-feedback-list-detail-link',
        '@variant:detail-navigation',
        '@binding:main',
      ],
    },
    async ({ page }) => {
      await expect(feedbackPage.resultCount).toBeVisible();
      const card = feedbackPage.getCardLinkForLegacySeed();
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute(
        'href',
        /^\/feedback\/[^/?]+(?:\?.*)?$/,
      );
      const href = await card.getAttribute('href');
      if (href === null)
        throw new Error('フィードバックカードのリンクがありません。');
      const url = new URL(href, page.url());
      const title = (await card.innerText()).trim();
      expect(title).not.toBe('');

      await card.click();
      await expect(page).toHaveURL(url.href);
      await expect(
        page
          .getByRole('region', { name: 'フィードバック詳細', exact: true })
          .getByRole('heading', { level: 1 }),
      ).toHaveText(title);
    },
  );

  test('アクセシビリティ違反がない', async ({ page }) => {
    const results = await new AxeBuilder({ page })
      .include('header')
      .include('main')
      .disableRules(['color-contrast'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
