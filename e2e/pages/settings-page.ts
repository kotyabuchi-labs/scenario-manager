import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * アプリ設定ページのPage Object
 */
export class SettingsPage extends BasePage {
  readonly title: Locator;
  readonly logoutButton: Locator;
  readonly discordDmSwitch: Locator;
  readonly discordDmLabel: Locator;
  readonly discordDmStatus: Locator;

  constructor(page: Page) {
    super(page);

    this.title = page.getByRole('heading', { name: 'アプリ設定', level: 1 });

    this.logoutButton = page
      .getByRole('region', { name: 'アカウント' })
      .getByRole('button', { name: 'ログアウト' });

    const discordDm = page.getByRole('region', { name: 'Discord DM通知' });
    this.discordDmSwitch = discordDm.getByRole('switch', {
      name: 'Discord DM通知',
    });
    this.discordDmLabel = discordDm.getByText('Discord DM通知', {
      exact: true,
    });
    this.discordDmStatus = discordDm.getByRole('status');
  }

  async goto() {
    await this.navigate('/settings');
  }
}
