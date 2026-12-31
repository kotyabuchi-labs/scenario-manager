import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * アプリ設定ページのPage Object
 */
export class SettingsPage extends BasePage {
  readonly title: Locator;
  readonly logoutButton: Locator;
  readonly discordDm: Locator;
  readonly discordDmSwitch: Locator;
  readonly discordDmLabel: Locator;
  readonly discordDmStatus: Locator;

  constructor(page: Page) {
    super(page);

    this.title = page.getByRole('heading', { name: 'アプリ設定', level: 1 });

    this.logoutButton = page
      .getByRole('region', { name: 'アカウント' })
      .getByRole('button', { name: 'ログアウト' });

    this.discordDm = page.getByRole('region', { name: 'Discord DM通知' });
    this.discordDmSwitch = this.discordDm.getByRole('switch', {
      name: 'Discord DM通知',
    });
    this.discordDmLabel = this.discordDm.getByText('Discord DM通知', {
      exact: true,
    });
    this.discordDmStatus = this.discordDm.getByRole('status');
  }

  /** 種類と届く時（「セッションの開始 前日」など）で、種類ごとのスイッチを選ぶ */
  discordDmKind(name: string) {
    return this.discordDm.getByRole('switch', { name });
  }

  async goto() {
    await this.navigate('/settings');
  }
}
