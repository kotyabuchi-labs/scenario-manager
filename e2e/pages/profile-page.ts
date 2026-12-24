import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * プロフィール設定ページのPage Object
 */
export class ProfilePage extends BasePage {
  readonly userNameInput: Locator;
  readonly nicknameInput: Locator;
  readonly bioTextarea: Locator;
  readonly publicProfileLink: Locator;
  readonly submitButton: Locator;
  readonly logoutButton: Locator;
  readonly discordDmSwitch: Locator;
  readonly discordDmLabel: Locator;
  readonly discordDmStatus: Locator;

  constructor(page: Page) {
    super(page);

    this.userNameInput = page.locator('#userName');
    this.nicknameInput = page.locator('#nickname');
    this.bioTextarea = page.locator('#bio');
    this.publicProfileLink = page.getByRole('link', {
      name: '公開プロフィールを開く',
    });
    this.submitButton = page.getByRole('button', { name: '更新する' });

    this.logoutButton = page
      .getByRole('region', { name: 'アカウント' })
      .getByRole('button', { name: 'ログアウト' });

    const notification = page.getByRole('region', { name: '通知' });
    this.discordDmSwitch = notification.getByRole('switch', {
      name: 'Discord DM通知',
    });
    this.discordDmLabel = notification.getByText('Discord DM通知', {
      exact: true,
    });
    this.discordDmStatus = notification.getByRole('status');
  }

  async goto() {
    await this.navigate('/profile');
  }
}
