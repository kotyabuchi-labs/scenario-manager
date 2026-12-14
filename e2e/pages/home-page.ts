import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * ホームダッシュボードのPage Object
 */
export class HomePage extends BasePage {
  readonly welcomeMessage: Locator;
  readonly upcomingSessionsHeading: Locator;
  readonly newScenariosHeading: Locator;
  readonly viewAllSessionsLink: Locator;
  readonly createSessionLink: Locator;
  readonly findScenariosLink: Locator;
  readonly todoRegion: Locator;
  readonly activityRegion: Locator;

  constructor(page: Page) {
    super(page);

    this.welcomeMessage = page.getByRole('heading', {
      level: 2,
      name: /^ようこそ、.+さん$/,
    });
    this.upcomingSessionsHeading = page.getByRole('heading', {
      name: '予定されているセッション',
    });
    this.newScenariosHeading = page.getByRole('heading', {
      name: '新着おすすめシナリオ',
    });
    // 「新着おすすめシナリオ」にも同じ名前のリンクがあるので、セクションで絞る
    this.viewAllSessionsLink = page
      .getByRole('region', { name: '予定されているセッション' })
      .getByRole('link', { name: 'すべて見る' });
    this.createSessionLink = page
      .getByRole('region', { name: '予定されているセッション' })
      .getByRole('link', { name: 'セッションを作成' });
    this.findScenariosLink = page
      .getByRole('region', { name: '新着おすすめシナリオ' })
      .getByRole('link', { name: 'シナリオを探す' });
    this.todoRegion = page.getByRole('region', { name: 'あなたの番' });
    this.activityRegion = page.getByRole('region', {
      name: '最近のアクティビティ',
    });
  }

  async goto() {
    await this.navigate('/home');
  }
}
