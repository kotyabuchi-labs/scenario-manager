import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/** シナリオの編集画面。 */
export class ScenarioEditPage extends BasePage {
  readonly form: Locator;
  readonly submitButton: Locator;

  constructor(page: Page) {
    super(page);
    this.form = page.getByRole('form', {
      name: 'シナリオを編集',
      exact: true,
    });
    this.submitButton = this.form.getByRole('button', {
      name: '保存する',
      exact: true,
    });
  }

  textbox(name: string) {
    return this.form.getByRole('textbox', { name, exact: true });
  }

  number(name: string) {
    return this.form.getByRole('spinbutton', { name, exact: true });
  }
}
