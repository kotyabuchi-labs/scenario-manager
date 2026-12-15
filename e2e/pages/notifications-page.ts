import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/** 通知の画面（/notifications）の Page Object。 */
export class NotificationsPage extends BasePage {
  readonly heading: Locator;
  /** 通知の行（日ごとのまとまりの中の、リンクを持つ項目）。 */
  readonly rows: Locator;
  /** 「未読」の印が付いた行。 */
  readonly unreadRows: Locator;

  constructor(page: Page) {
    super(page);
    const main = page.getByRole('main');
    this.heading = main.getByRole('heading', {
      level: 1,
      name: '通知',
      exact: true,
    });
    this.rows = main
      .getByRole('listitem')
      .filter({ has: page.getByRole('link') });
    this.unreadRows = this.rows.filter({ hasText: /未読$/ });
  }

  /** 未読の件数の表示（「未読 N件」）。 */
  unreadCount(count: number) {
    return this.page
      .getByRole('main')
      .getByText(`未読 ${count}件`, { exact: true });
  }

  /** view を指定して開く。既定は未読だけ。 */
  async goto(view: 'unread' | 'all' = 'unread') {
    await this.navigate(
      view === 'all' ? '/notifications?view=all' : '/notifications',
    );
  }
}
