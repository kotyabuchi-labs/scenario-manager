import { expect } from '@playwright/test';

import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * スケジュール提出ページのPage Object
 */
export class AvailabilityPage extends BasePage {
  // ページヘッダー
  readonly pageTitle: Locator;
  readonly backLink: Locator;

  // スケジュール入力
  readonly startInput: Locator;
  readonly endInput: Locator;
  readonly addButton: Locator;
  readonly editorErrorAlert: Locator;

  // 保存
  readonly saveButton: Locator;
  readonly successMessage: Locator;

  // 状態表示
  readonly emptyScheduleMessage: Locator;
  readonly scheduleCountText: Locator;
  /** 「あなたのスケジュール」に並ぶ、自分の時間帯。 */
  readonly myTimeBlockRows: Locator;
  /** 提出済みか未提出かの表示。 */
  readonly submissionStatus: Locator;

  constructor(page: Page) {
    super(page);

    // ページヘッダー
    const panel = page.getByRole('region', {
      name: 'スケジュールの提出',
      exact: true,
    });
    this.pageTitle = panel.getByRole('heading', {
      level: 1,
      name: 'スケジュールの提出',
      exact: true,
    });
    this.backLink = panel.getByRole('link', {
      name: 'セッション詳細に戻る',
      exact: true,
    });

    // スケジュール入力
    this.startInput = page.getByLabel('開始', { exact: true });
    this.endInput = page.getByLabel('終了', { exact: true });
    this.addButton = page.getByRole('button', {
      name: 'スケジュールを追加',
      exact: true,
    });
    this.editorErrorAlert = page
      .getByRole('region', { name: /に追加$/ })
      .getByRole('alert');

    // 保存
    const actionBar = page.getByRole('region', { name: '選択内容と操作' });
    this.saveButton = actionBar.getByRole('button', {
      name: '提出を保存',
      exact: true,
    });
    this.successMessage = actionBar.getByText('スケジュールを保存しました。', {
      exact: true,
    });

    // 状態表示
    this.emptyScheduleMessage = page
      .getByRole('main')
      .getByText('まだスケジュールがありません。', { exact: true })
      .filter({ visible: true });
    this.scheduleCountText = actionBar.getByText(/^合計 .+ \/ \d+件$/);
    this.myTimeBlockRows = page.getByRole('listitem').filter({
      has: page.getByRole('button', { name: /を削除$/ }),
    });
    this.submissionStatus = actionBar.getByRole('status');
  }

  /** スケジュール提出ページに遷移 */
  async goto(sessionId: string) {
    await this.navigate(`/sessions/${sessionId}/schedule/availability`);
  }

  /**
   * 画面の準備（hydration）が終わるまで待つ。その前に押したクリックは捨てられる。
   * 入力欄の既定値は hydration 後の effect で入るため、空でなくなったことを目印にする。
   */
  async waitForReady() {
    await expect(this.startInput).not.toHaveValue('');
    await expect(this.endInput).not.toHaveValue('');
  }

  /** 時間ブロックを追加する */
  async addTimeBlock(start: string, end: string) {
    await this.waitForReady();
    await this.startInput.fill(start);
    await this.endInput.fill(end);
    await this.addButton.click();
  }

  /** スケジュールの提出を保存する */
  async save() {
    await this.saveButton.click();
  }
}
