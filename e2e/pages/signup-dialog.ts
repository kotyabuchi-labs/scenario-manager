import { expect } from '@playwright/test';

import type { Locator, Page } from '@playwright/test';

/** 初回ログインのあとに自動で開く「プロフィール設定」のダイアログ */
export class SignupDialog {
  readonly dialog: Locator;
  readonly completedMessage: Locator;
  readonly notificationHeading: Locator;
  readonly startButton: Locator;

  constructor(page: Page) {
    this.dialog = page.getByRole('dialog', {
      name: 'プロフィール設定',
      exact: true,
    });
    // 読み上げ用の同じ文言が別にあるので、画面に見える方に絞る
    this.completedMessage = this.dialog
      .getByText('登録が完了しました！', { exact: true })
      .and(this.dialog.locator('strong'));
    this.notificationHeading = this.dialog.getByRole('heading', {
      name: 'DiscordのDMで通知を受け取りますか？',
    });
    this.startButton = this.button('はじめる');
  }

  button(name: string) {
    return this.dialog.getByRole('button', { name, exact: true });
  }

  /** 1手順目。必須のユーザーIDと表示名を入れて進む */
  async fillBasic(values: { userName: string; nickname: string }) {
    const userName = this.dialog.getByRole('textbox', { name: /^ユーザーID/ });
    // 画面が操作できるようになると、最初の欄にフォーカスが移る。その前に入れた文字は残らない。
    await expect(userName).toBeFocused();
    await userName.fill(values.userName);
    await this.dialog
      .getByRole('textbox', { name: /^表示名/ })
      .fill(values.nickname);
    await this.button('次へ').click();
  }

  /** 2手順目。任意の自己紹介を入れて進む */
  async fillDetails(bio: string) {
    await this.dialog.getByRole('textbox', { name: /^自己紹介/ }).fill(bio);
    await this.button('次へ').click();
  }
}
