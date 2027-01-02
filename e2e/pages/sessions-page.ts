import { expect } from '@playwright/test';

import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * セッション一覧ページのPage Object
 */
export class SessionsPage extends BasePage {
  readonly listPane: Locator;
  readonly detailPane: Locator;
  readonly detailToc: Locator;

  // 公開募集のコンテンツ
  readonly recruitmentCards: Locator;
  readonly recruitmentApplyHeading: Locator;
  readonly recruitmentPendingHeading: Locator;
  readonly cancelApplicationButton: Locator;
  readonly cancelApplicationDialog: Locator;
  readonly resultCount: Locator;
  readonly sortGroup: Locator;
  readonly emptyMessage: Locator;
  private readonly filters: Locator;
  private readonly filterButton: Locator;
  private readonly filterSheet: Locator;

  // LoginPrompt
  readonly loginPromptText: Locator;

  constructor(page: Page) {
    super(page);

    this.listPane = page.getByRole('region', {
      name: 'セッション一覧',
      exact: true,
    });
    this.detailPane = page.getByRole('region', {
      name: 'セッション詳細',
      exact: true,
    });
    this.detailToc = this.detailPane.getByRole('navigation', {
      name: '目次',
      exact: true,
    });

    this.recruitmentCards = this.listPane.getByRole('article');
    this.recruitmentApplyHeading = this.detailPane.getByRole('heading', {
      level: 2,
      name: '参加を申請する',
      exact: true,
    });
    this.recruitmentPendingHeading = this.detailPane.getByRole('heading', {
      level: 2,
      name: '参加申請の承認をお待ちください',
      exact: true,
    });
    this.cancelApplicationButton = this.detailPane.getByRole('button', {
      name: '申請を取り消す',
      exact: true,
    });
    this.cancelApplicationDialog = page.getByRole('alertdialog', {
      name: '参加申請を取り消しますか？',
      exact: true,
    });
    this.resultCount = this.listPane
      .locator('[aria-live="polite"]')
      .and(this.listPane.getByText(/^\d+件$/))
      .filter({ visible: true });
    this.sortGroup = this.listPane.getByRole('radiogroup', {
      name: '並び替え',
      exact: true,
    });
    this.emptyMessage = this.listPane.getByRole('heading', {
      name: '条件に合う募集はありません',
      exact: true,
    });
    this.filterButton = this.listPane
      .getByRole('button', { name: /^絞り込み/ })
      .filter({ visible: true });
    this.filterSheet = page.getByRole('dialog', {
      name: '絞り込み',
      exact: true,
    });
    this.filters = this.listPane
      .getByRole('region', { name: '絞り込み', exact: true })
      .or(this.filterSheet)
      .filter({ visible: true });

    // LoginPrompt
    this.loginPromptText = page.getByText(/ログインが必要です/);
  }

  /** 公開募集一覧に遷移 */
  async goto() {
    await this.navigate('/recruitments');
  }

  /** まだ申請していない募集中の詳細を直接開き、申請のフォームが出るまで待つ */
  async gotoRecruitment(sessionId: string) {
    await this.navigate(`/recruitments/${sessionId}`);
    // ストリーミング中は、表示用の本文と非表示のコピーが一時的に共存する。
    await expect(this.recruitmentApplyHeading).toHaveCount(1);
    await expect(this.recruitmentApplyHeading).toBeVisible();
  }

  /** 個人の一覧または履歴に遷移 */
  async gotoPersonal(view: 'upcoming' | 'history') {
    await this.navigate(view === 'history' ? '/sessions/history' : '/sessions');
  }

  /**
   * PC で詳細の左に出る縮めた一覧の読み込みを待つ。
   * 見出しの件数は、「参加予定」と「日程調整・募集中」の両方を取得し終えたときに出る。
   */
  async waitForCompactList() {
    await this.listPane
      .getByRole('navigation', { name: 'セッション' })
      .getByText(/^\d+件$/)
      .waitFor();
  }

  /** 開いている画面から、メニューのリンクで個人の一覧へ移る。読み込み済みの一覧を持ったまま移れる */
  async openPersonalFromMenu() {
    await this.page
      .getByRole('navigation')
      .getByRole('link', { name: 'セッション', exact: true })
      .filter({ visible: true })
      .click();
    await expect(this.page).toHaveURL(
      ({ pathname }) => pathname === '/sessions',
    );
  }

  /** 個人の一覧の区画（「参加予定」など）の中の、1つのセッションのカード */
  upcomingCard(section: '参加予定' | '日程調整・募集中', sessionName: string) {
    return this.listPane
      .getByRole('region', { name: section, exact: true })
      .getByRole('article')
      .filter({
        has: this.page.getByRole('link', { name: sessionName, exact: true }),
      });
  }

  /** 狭い画面ではシートを開いて履歴リンクを表示する。 */
  async showHistoryLink() {
    const link = this.page
      .getByRole('link', { name: '過去のセッション', exact: true })
      .filter({ visible: true });
    await link.or(this.filterButton).first().waitFor({ state: 'visible' });
    if (await this.filterButton.isVisible()) await this.filterButton.click();
    return link;
  }

  /** 過去のセッションから予定のグループへ戻るリンク。狭い画面ではシートを開いてから返す */
  async upcomingGroupLink(label: string) {
    const link = this.page
      .getByRole('navigation', { name: '表示の切り替え' })
      .getByRole('link', { name: new RegExp(`^${label}`) })
      .filter({ visible: true });
    await link.or(this.filterButton).first().waitFor({ state: 'visible' });
    if (await this.filterButton.isVisible()) await this.filterButton.click();
    return link;
  }

  /** 常設パネルかシートの絞り込みで条件を変え、シートなら閉じて一覧に戻る */
  private async changeFilters(change: () => Promise<void>) {
    await this.filters.or(this.filterButton).waitFor({ state: 'visible' });
    const shouldOpenSheet = await this.filterButton.isVisible();
    if (shouldOpenSheet) await this.filterButton.click();

    await change();

    if (shouldOpenSheet) {
      await this.filterSheet
        .getByRole('button', { name: /^\d+件を表示$/ })
        .click();
      await this.filterSheet.waitFor({ state: 'hidden' });
    }
  }

  /** 絞り込みでキーワードを確定する */
  async search(keyword: string) {
    await this.changeFilters(async () => {
      const input = this.filters.getByRole('searchbox', {
        name: 'キーワード',
        exact: true,
      });
      await input.fill(keyword);
      await input.press('Enter');
    });
  }

  /** 募集を、フォローしている人が主催するものだけに絞る */
  async filterByFollowing() {
    await this.changeFilters(async () => {
      await this.filters
        .getByText('フォロー中の主催者', { exact: true })
        .click();
      await expect(
        this.filters.getByRole('checkbox', {
          name: 'フォロー中の主催者',
          exact: true,
        }),
      ).toBeChecked();
    });
  }

  /** 開いている募集に、メッセージを添えてプレイヤーとして申請する */
  async applyAsPlayer(message: string) {
    await this.detailPane
      .getByRole('textbox', { name: /^GMへのメッセージ/ })
      .fill(message);
    await this.detailPane
      .getByRole('button', { name: 'プレイヤーとして申請する', exact: true })
      .click();
    await expect(this.recruitmentPendingHeading).toBeVisible();
    // 見出しは保存を待たずに出る。取り消せるようになったら、申請が保存されている。
    await expect(this.cancelApplicationButton).toBeEnabled();
  }

  /** 開いている募集の、承認待ちの申請を確認のダイアログから取り消す */
  async cancelApplication() {
    await this.cancelApplicationButton.click();
    await this.cancelApplicationDialog
      .getByRole('button', { name: '申請を取り消す', exact: true })
      .click();
    await expect(this.cancelApplicationDialog).toBeHidden();
  }
}
