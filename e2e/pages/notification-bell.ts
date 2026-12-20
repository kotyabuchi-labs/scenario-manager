import type { Locator, Page } from '@playwright/test';

/** ヘッダーの通知のベル（PC はパネルを開くボタン、スマホは通知の画面へのリンク）。 */
export class NotificationBell {
  constructor(readonly page: Page) {}

  /** アクセシブル名（「通知（未読 N件）」か「通知」）で、いまの幅で見えているベルを探す。 */
  bell(unreadCount: number): Locator {
    const name = unreadCount > 0 ? `通知（未読 ${unreadCount}件）` : '通知';
    return this.page
      .getByLabel(name, { exact: true })
      .filter({ visible: true });
  }

  /**
   * action（画面を開く・再読み込みする）のあと、ベルの未読の件数の取得が終わるまで待つ。
   * 取得の前のベルは件数0と同じ「通知」と出るので、取得を待たずに件数を確かめると、保存の失敗や取得の遅れを見逃す。
   */
  async loadSummary(action: () => Promise<unknown>) {
    const loaded = this.page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/notifications/summary' &&
        response.ok(),
    );
    await action();
    await loaded;
  }

  /** PC のベルで開くパネル。 */
  get panel(): Locator {
    return this.page.getByRole('dialog', { name: '最近の通知' });
  }

  /** メインメニュー（PC のサイドメニュー、スマホの下のナビ）のリンクで別の画面へ移る。 */
  async moveTo(label: string) {
    await this.page
      .getByRole('navigation')
      .getByRole('link', { name: label, exact: true })
      .filter({ visible: true })
      .click();
  }
}
