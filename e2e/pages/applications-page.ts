import { expect } from '@playwright/test';

import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/** 状態の絞り込みの選択肢（左パネルの radio のラベル） */
type ApplicationStatusLabel = 'すべて' | '承認待ち' | '承認済み';

/**
 * 申請管理ページのPage Object
 *
 * 左パネルにセッションの要約・状態の絞り込み（radio）・検索、
 * 右パネルに見出し「参加申請」と申請カードの一覧を置く。
 */
export class ApplicationsPage extends BasePage {
  /** 一覧の見出し（h1） */
  readonly heading: Locator;
  /** 状態の絞り込み */
  readonly statusGroup: Locator;
  /** 申請者名の検索欄 */
  readonly searchInput: Locator;
  /** 申請カード */
  readonly applicationCards: Locator;
  /** セッション詳細へ戻るリンク */
  readonly backLink: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', {
      level: 1,
      name: '参加申請',
      exact: true,
    });
    this.statusGroup = page.getByRole('radiogroup', { name: '状態' });
    this.searchInput = page.getByRole('searchbox', { name: '申請者名で検索' });
    this.applicationCards = page.getByRole('article', { name: /さんの申請$/ });
    this.backLink = page.getByRole('link', {
      name: 'セッション詳細に戻る',
      exact: true,
    });
  }

  /** 申請管理ページに遷移 */
  async goto(sessionId: string) {
    await this.navigate(`/sessions/${sessionId}/applications`);
  }

  /** 申請を承認し、承認の知らせが出るまで待つ */
  async approve(applicantName: string) {
    await this.applicationCards
      .getByRole('button', {
        name: `${applicantName}の申請を承認する`,
        exact: true,
      })
      .click();
    await expect(
      this.page.getByText(`${applicantName}さんの申請を承認しました`, {
        exact: true,
      }),
    ).toBeAttached();
  }

  /** 状態の選択肢（名前は「承認待ち 2件」のように件数を含む） */
  statusOption(label: ApplicationStatusLabel): Locator {
    return this.statusGroup.getByRole('radio', {
      name: new RegExp(`^${label}`),
    });
  }

  /** 状態を選ぶ（radio の input は隠れているため、見えているラベルを押す） */
  async selectStatus(label: ApplicationStatusLabel) {
    await this.statusGroup.getByText(label, { exact: true }).click();
  }
}
