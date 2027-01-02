import { expect } from '@playwright/test';

import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * アプリ設定ページのPage Object
 */
export class SettingsPage extends BasePage {
  readonly title: Locator;
  readonly logoutButton: Locator;
  readonly withdrawButton: Locator;
  readonly withdrawDialog: Locator;
  readonly withdrawField: Locator;
  readonly discordDm: Locator;
  readonly discordDmSwitch: Locator;
  readonly discordDmLabel: Locator;
  readonly discordDmStatus: Locator;
  readonly push: Locator;
  readonly pushSwitch: Locator;
  /** ブラウザの登録と突き合わせている間と、保存している間は data-readonly が付き、押しても切り替わらない */
  readonly pushControl: Locator;
  readonly pushLabel: Locator;
  readonly pushStatus: Locator;

  constructor(page: Page) {
    super(page);

    this.title = page.getByRole('heading', { name: 'アプリ設定', level: 1 });

    this.logoutButton = page
      .getByRole('region', { name: 'アカウント' })
      .getByRole('button', { name: 'ログアウト' });
    this.withdrawButton = page
      .getByRole('region', { name: 'アカウント' })
      .getByRole('button', { name: '退会する' });
    this.withdrawDialog = page.getByRole('alertdialog', {
      name: '退会しますか？',
    });
    this.withdrawField = this.withdrawDialog.getByRole('textbox', {
      name: '確認のため「退会する」と入力してください',
    });

    this.discordDm = page.getByRole('region', { name: 'DM通知' });
    this.discordDmSwitch = this.discordDm.getByRole('switch', {
      name: 'DM通知',
    });
    this.discordDmLabel = this.discordDm.getByText('DM通知', {
      exact: true,
    });
    this.discordDmStatus = this.discordDm.getByRole('status');

    this.push = page.getByRole('region', { name: 'プッシュ通知' });
    this.pushSwitch = this.push.getByRole('switch', { name: 'プッシュ通知' });
    this.pushControl = this.push
      .locator('[data-scope="switch"][data-part="root"]')
      .filter({ has: page.getByRole('switch', { name: 'プッシュ通知' }) });
    this.pushLabel = this.push.getByText('プッシュ通知', { exact: true });
    this.pushStatus = this.push.getByRole('status');
  }

  /** 種類と届く時（「セッションの開始 前日」など）で、種類ごとのスイッチを選ぶ */
  discordDmKind(name: string) {
    return this.discordDm.getByRole('switch', { name });
  }

  /** プッシュ通知の種類のスイッチ。名前は discordDmKind と同じ形 */
  pushKind(name: string) {
    return this.push.getByRole('switch', { name });
  }

  async goto() {
    await this.navigate('/settings');
    // ブラウザの許可の状態が分かると案内が増え、下の欄の位置がずれるので、先に待つ
    await expect(this.pushStatus).not.toBeEmpty();
  }
}
