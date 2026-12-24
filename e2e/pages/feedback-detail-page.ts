import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * フィードバック詳細ページのPage Object
 */
export class FeedbackDetailPage extends BasePage {
  readonly backLink: Locator;
  readonly heading: Locator;
  readonly voteButton: Locator;
  readonly voteCount: Locator;
  readonly commentInput: Locator;
  /** 運営だけに出る、添えられた画面の要素。 */
  readonly elementInfo: Locator;

  constructor(page: Page) {
    super(page);

    const detail = page.getByRole('region', {
      name: 'フィードバック詳細',
      exact: true,
    });
    this.backLink = page
      .getByRole('link', { name: '一覧に戻る', exact: true })
      .filter({ visible: true });
    this.heading = detail.getByRole('heading', { level: 1 });
    this.voteButton = detail.getByRole('button', {
      name: '投票する',
      exact: true,
    });
    this.voteCount = this.voteButton.locator('[aria-live="polite"]');
    this.commentInput = detail.getByRole('textbox', {
      name: 'コメント',
      exact: true,
    });
    this.elementInfo = detail.getByRole('region', {
      name: '選ばれた要素',
      exact: true,
    });
  }

  async goto(feedbackId: string) {
    await this.navigate(`/feedback/${feedbackId}`);
  }

  /** 投票ボタンのaria-pressed状態を取得 */
  async isVoted() {
    return (await this.voteButton.getAttribute('aria-pressed')) === 'true';
  }

  /** 投票数をnumberとして取得 */
  async getVoteCountValue() {
    const text = await this.voteCount.textContent();
    return Number.parseInt(text ?? '0', 10);
  }
}
