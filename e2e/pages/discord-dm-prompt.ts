import type { Locator, Page } from '@playwright/test';

/** 登録済みの利用者に、Discord のログインのあとで出すDM通知の確認。 */
export class DiscordDmPromptDialog {
  readonly dialog: Locator;
  readonly question: Locator;

  constructor(page: Page) {
    this.dialog = page.getByRole('dialog', {
      name: 'Discordの通知',
      exact: true,
    });
    this.question = this.dialog.getByRole('heading', {
      name: 'DiscordのDMで通知を受け取りますか？',
    });
  }

  button(name: '受け取る' | '受け取らない' | '閉じる'): Locator {
    return this.dialog.getByRole('button', { name, exact: true });
  }
}
