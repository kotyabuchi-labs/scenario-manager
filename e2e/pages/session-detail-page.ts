import { expect } from '@playwright/test';

import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * セッション詳細ページのPage Object
 */
export class SessionDetailPage extends BasePage {
  // ヘッダー
  readonly pageTitle: Locator;
  readonly backLink: Locator;
  readonly editButton: Locator;

  // アクションボタン
  readonly participateButton: Locator;

  // 基本情報セクション
  readonly basicInfoSection: Locator;
  readonly descriptionSection: Locator;
  readonly copyUrlButton: Locator;

  // 参加者セクション
  readonly participantsSection: Locator;

  // GMメモセクション
  readonly gmNotesSection: Locator;

  // 会場・ツールとタイムライン
  readonly toolsSection: Locator;
  readonly timelineSection: Locator;

  // フェーズ
  readonly phaseSection: Locator;

  // メニュー
  readonly moreActionsButton: Locator;

  // ダイアログ
  readonly participationDialog: Locator;
  readonly cancelSessionDialog: Locator;
  readonly completeSessionDialog: Locator;
  readonly withdrawDialog: Locator;

  constructor(page: Page) {
    super(page);

    // ヘッダー
    this.pageTitle = page.getByRole('heading', { level: 1 });
    this.backLink = page.getByRole('link', { name: '一覧に戻る' });
    this.editButton = page.getByRole('button', { name: '基本情報を編集' });

    // アクションボタン
    this.participateButton = page
      .getByRole('region', { name: '参加を申請する', exact: true })
      .getByRole('button', { name: '参加申請', exact: true });

    // セクション
    this.basicInfoSection = page.getByRole('region', {
      name: '基本情報',
      exact: true,
    });
    this.copyUrlButton = this.basicInfoSection.getByRole('button', {
      name: 'URLをコピー',
      exact: true,
    });
    this.descriptionSection = page.getByRole('region', {
      name: '募集内容',
      exact: true,
    });
    this.participantsSection = page.getByRole('region', {
      name: '参加者',
      exact: true,
    });
    this.gmNotesSection = page.getByRole('region', {
      name: 'GMメモ',
      exact: true,
    });
    this.toolsSection = page.getByRole('region', {
      name: '会場・ツール',
      exact: true,
    });
    this.timelineSection = page.getByRole('region', {
      name: 'タイムライン',
      exact: true,
    });

    // フェーズ
    this.phaseSection = page.getByRole('region', { name: '進行状況' });

    // メニュー
    this.moreActionsButton = this.phaseSection.getByRole('button', {
      name: 'セッションの操作',
      exact: true,
    });

    // ダイアログ
    this.participationDialog = page.getByRole('dialog', { name: /参加申請/ });
    this.cancelSessionDialog = page.getByRole('alertdialog', {
      name: 'セッションを取り消しますか？',
      exact: true,
    });
    this.completeSessionDialog = page.getByRole('dialog', { name: /完了/ });
    this.withdrawDialog = page.getByRole('dialog', { name: /辞退/ });
  }

  /** セッション詳細ページに遷移 */
  async goto(sessionId: string) {
    await this.navigate(`/sessions/${sessionId}`);
    // ストリーミング中は、表示用のセクションと非表示のコピーが一時的に共存する。
    await this.basicInfoSection.filter({ visible: true }).waitFor();
    await expect(this.basicInfoSection).toHaveCount(1);
  }

  /** 基本情報に表示している公開範囲 */
  get visibility() {
    return this.basicInfoSection
      .getByRole('term')
      .filter({ hasText: /^公開範囲$/ })
      .locator('..')
      .getByRole('definition');
  }

  /** 「招待を送る」のダイアログを開き、中の検索欄と候補を返す */
  async openInvite() {
    await this.basicInfoSection
      .getByRole('button', { name: '招待を送る', exact: true })
      .click();
    const dialog = this.page.getByRole('dialog', {
      name: '招待を送る',
      exact: true,
    });
    await expect(dialog).toBeVisible();
    return {
      dialog,
      search: dialog.getByRole('textbox', {
        name: '利用者を探す',
        exact: true,
      }),
      /** 検索した名前の候補（1人に絞れる名前で探しているとき） */
      candidates: dialog.getByRole('checkbox'),
    };
  }

  /** 参加申請ボタンをクリック */
  async clickParticipateButton() {
    await this.participateButton.click();
  }

  /** キャンセルボタンをクリック */
  async clickCancelSessionButton() {
    await this.clickMoreActionsMenu();
    await this.page
      .getByRole('menuitem', { name: 'セッションを取り消す', exact: true })
      .click();
  }

  /** 理由と確認の言葉を入れて、セッションを取り消す */
  async cancelSession(reason: string) {
    await this.clickCancelSessionButton();
    const dialog = this.cancelSessionDialog;
    await dialog.getByRole('textbox', { name: /^取り消し理由/ }).fill(reason);
    await dialog
      .getByRole('textbox', {
        name: '確認のため「取り消す」と入力してください',
        exact: true,
      })
      .fill('取り消す');
    await dialog
      .getByRole('button', { name: 'セッションを取り消す', exact: true })
      .click();
    await expect(dialog).toBeHidden();
  }

  /** 確認のダイアログで、募集を締め切る */
  async closeRecruiting() {
    await this.phaseSection
      .getByRole('button', { name: '募集を締め切る', exact: true })
      .click();
    const dialog = this.page.getByRole('alertdialog', {
      name: '募集を締め切りますか？',
      exact: true,
    });
    await dialog.getByRole('button', { name: '締め切る', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  /** 「セッションの操作」のメニューと確認のダイアログで、募集を再開する */
  async reopenRecruiting() {
    await this.clickMoreActionsMenu();
    await this.page
      .getByRole('menuitem', { name: '募集を再開する', exact: true })
      .click();
    const dialog = this.page.getByRole('alertdialog', {
      name: '募集を再開しますか？',
      exact: true,
    });
    await dialog.getByRole('button', { name: '再開する', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  /** 「セッションの操作」のメニューから、メッセージを添えて日程の再調整を始める */
  async reschedule(message: string) {
    await this.clickMoreActionsMenu();
    await this.page
      .getByRole('menuitem', { name: '日程を再調整する', exact: true })
      .click();
    const dialog = this.page.getByRole('dialog', {
      name: '日程の再調整',
      exact: true,
    });
    await dialog
      .getByRole('textbox', { name: '参加者へのメッセージ', exact: true })
      .fill(message);
    await dialog
      .getByRole('button', { name: '再調整を始める', exact: true })
      .click();
    await expect(dialog).toBeHidden();
  }

  /** 参加者のカード */
  participantCard(name: string) {
    return this.participantsSection.getByRole('listitem').filter({
      has: this.page.getByText(name, { exact: true }),
    });
  }

  /** 参加者のカードのメニューから、メッセージを添えて参加者を外す */
  async removeParticipant(name: string, message: string) {
    await this.participantCard(name)
      .getByRole('button', { name: `${name}の操作`, exact: true })
      .click();
    await this.page
      .getByRole('menuitem', { name: '参加者から外す', exact: true })
      .click();
    const dialog = this.page.getByRole('dialog', {
      name: `${name}さんを参加者から外す`,
      exact: true,
    });
    await dialog
      .getByRole('textbox', { name: `${name}さんへのメッセージ` })
      .fill(message);
    await dialog.getByRole('button', { name: '外す', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  /** 「参加者を追加」のダイアログで、ユーザーID で探した人をプレイヤーとして追加する */
  async addPlayer(userName: string) {
    await this.participantsSection
      .getByRole('button', { name: '参加者を追加', exact: true })
      .click();
    const dialog = this.page.getByRole('dialog', {
      name: '参加者を追加',
      exact: true,
    });
    await dialog
      .getByRole('textbox', { name: '利用者を探す', exact: true })
      .fill(userName);
    await dialog.getByText(`@${userName}`, { exact: true }).click();
    await expect(
      dialog.getByRole('radio', { name: 'プレイヤー', exact: true }),
    ).toBeChecked();
    await dialog
      .getByRole('button', { name: '参加を確定', exact: true })
      .click();
    await expect(dialog).toBeHidden();
  }

  /** 完了ボタンをクリック */
  async clickCompleteButton() {
    await this.phaseSection
      .getByRole('button', { name: 'セッションを完了にする', exact: true })
      .click();
  }

  /** 申請管理リンクをクリック */
  async clickApplicationsLink() {
    await this.participantsSection
      .getByRole('link', { name: '申請管理', exact: true })
      .click();
  }

  /** 募集中セッションのスケジュール提出導線をクリック */
  async clickScheduleLink() {
    await this.clickMoreActionsMenu();
    await this.page
      .getByRole('menuitem', { name: /^スケジュールを(?:提出|更新)$/ })
      .click();
  }

  /** その他の操作メニューを開く */
  async clickMoreActionsMenu() {
    await this.moreActionsButton.click();
  }

  /** 欄の編集を保存し、サーバーが受け付けて編集が閉じるまで待つ */
  async saveSection(section: Locator) {
    const save = section.getByRole('button', { name: '保存', exact: true });
    const response = this.page.waitForResponse(
      (candidate) =>
        candidate.request().method() === 'POST' &&
        candidate.url() === this.page.url(),
    );
    await save.click();
    expect((await response).ok()).toBe(true);
    await expect(save).toHaveCount(0);
  }

  /** 現在のフェーズテキストを取得 */
  async getPhaseText() {
    return this.phaseSection.textContent();
  }
}
