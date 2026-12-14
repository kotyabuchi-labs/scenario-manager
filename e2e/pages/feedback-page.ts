import { expect } from '@playwright/test';

import { legacyContextFromEnvironment } from '../fixtures/legacyContext';
import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * フィードバック一覧ページのPage Object
 */
export class FeedbackPage extends BasePage {
  readonly heading: Locator;
  readonly searchInput: Locator;
  readonly newPostButton: Locator;
  readonly postDialog: Locator;
  readonly categoryOptions: Locator;
  readonly feedbackCards: Locator;
  readonly sortOptions: Locator;
  readonly loadMoreButton: Locator;
  readonly resultCount: Locator;

  constructor(page: Page) {
    super(page);

    const results = page.getByRole('region', {
      name: 'みんなのフィードバック',
      exact: true,
    });
    this.heading = results.getByRole('heading', {
      level: 1,
      name: 'みんなのフィードバック',
    });
    this.searchInput = results.getByRole('searchbox', {
      name: 'フィードバックを検索',
    });
    this.newPostButton = page
      .getByRole('banner')
      .getByRole('button', { name: 'フィードバックを送る', exact: true });
    this.postDialog = page.getByRole('dialog', {
      name: 'フィードバックを送る',
    });
    this.categoryOptions = page
      .getByRole('radiogroup', { name: '種類' })
      .getByRole('radio');
    this.feedbackCards = results.getByTestId('feedback-card');
    this.sortOptions = results.getByRole('group', { name: '並び替え' });
    this.loadMoreButton = page.getByRole('button', { name: 'もっと見る' });
    this.resultCount = results.getByText(/^\d+件$/);
  }

  /** 一覧は読み込み後に描画されるので、件数の表示（0件を含む）が出るまで待つ */
  async goto() {
    await this.navigate('/feedback');
    await expect(this.resultCount).toBeVisible();
  }

  async openQuickActions() {
    await this.page.getByRole('button', { name: 'メニューを開く' }).click();
    return this.page.getByRole('region', { name: 'クイック操作' });
  }

  async openPostDialog() {
    if (await this.newPostButton.isVisible()) {
      await this.newPostButton.click();
      return;
    }
    await (await this.openQuickActions())
      .getByRole('button', { name: 'フィードバック', exact: true })
      .click();
  }

  /** 最初のフィードバックカードの投票ボタンを取得 */
  getVoteButton(cardIndex = 0) {
    return this.feedbackCards
      .nth(cardIndex)
      .getByRole('button', { name: /投票/ });
  }

  /** フィードバックカードの投票数（投票ボタン内の読み上げ領域）を取得 */
  getVoteCount(cardIndex = 0) {
    return this.getVoteButton(cardIndex).locator('[aria-live="polite"]');
  }

  /** フィードバックカードのタイトルリンクを取得 */
  getCardLink(cardIndex = 0) {
    return this.feedbackCards.nth(cardIndex).getByRole('link');
  }

  /** 隔離runnerでは、この実行が所有するseedの投稿だけを選ぶ。 */
  getCardLinkForLegacySeed() {
    const ownerTag = legacyContextFromEnvironment()?.context.ownerTag;
    return ownerTag
      ? this.feedbackCards.getByRole('link', {
          name: `legacy-${ownerTag} feedback`,
          exact: true,
        })
      : this.getCardLink();
  }

  /** 最初のフィードバックカードをクリックして詳細に遷移 */
  async clickCard(index = 0) {
    await this.getCardLink(index).click();
    await this.page.waitForLoadState('domcontentloaded');
  }
}
