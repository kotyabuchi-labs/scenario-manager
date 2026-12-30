import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * 利用者のページのPage Object
 */
export class UserPage extends BasePage {
  readonly followButton: Locator;

  constructor(page: Page) {
    super(page);
    this.followButton = page.getByRole('button', {
      name: /さんをフォロー(する|中)$/,
    });
  }

  /** URL の /users/ に続く部分（「@」とユーザーID、または内部の ID）で開く */
  async goto(pageId: string) {
    await this.navigate(`/users/${pageId}`);
  }

  /** 自分のページで、フォロー中かフォロワーの一覧を開く */
  async openPeople(label: 'フォロー中' | 'フォロワー') {
    await this.page
      .getByRole('button', { name: new RegExp(`${label}$`) })
      .click();
    return this.page.getByRole('dialog', { name: new RegExp(`^${label}`) });
  }

  /** 開いているフォロワーの一覧で、1人をメニューから外す */
  async removeFollower(nickname: string) {
    await this.page
      .getByRole('button', { name: `${nickname}さんの操作`, exact: true })
      .click();
    await this.page
      .getByRole('menuitem', { name: 'フォロワーから外す', exact: true })
      .click();
    await this.page
      .getByRole('alertdialog')
      .getByRole('button', { name: '外す', exact: true })
      .click();
  }
}
