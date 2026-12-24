import { expect } from '@playwright/test';

import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/** 選択肢が開くのを待つ時間。過ぎたら押し直す */
const SELECT_OPEN_TIMEOUT_MS = 1_000;

/** シナリオの登録画面。 */
export class ScenarioNewPage extends BasePage {
  readonly form: Locator;
  readonly submitButton: Locator;
  readonly cancelLink: Locator;
  readonly backLink: Locator;
  readonly removeImageButton: Locator;
  readonly imagePreview: Locator;

  constructor(page: Page) {
    super(page);
    this.form = page.getByRole('form', {
      name: 'シナリオを登録',
      exact: true,
    });
    this.submitButton = this.form.getByRole('button', {
      name: '登録する',
      exact: true,
    });
    this.cancelLink = this.form.getByRole('link', {
      name: 'キャンセル',
      exact: true,
    });
    this.backLink = page
      .getByRole('complementary', { name: 'シナリオ登録の案内', exact: true })
      .getByRole('link', { name: '一覧に戻る', exact: true });
    this.removeImageButton = this.form.getByRole('button', {
      name: 'サムネイル画像を外す',
      exact: true,
    });
    this.imagePreview = this.form.getByRole('img', {
      name: 'サムネイル画像のプレビュー',
      exact: true,
    });
  }

  async goto() {
    await this.navigate('/scenarios/new');
  }

  textbox(name: string) {
    return this.form.getByRole('textbox', { name, exact: true });
  }

  number(name: string) {
    return this.form.getByRole('spinbutton', { name, exact: true });
  }

  /** 必須の3項目を入れる */
  async fillRequired(values: {
    name: string;
    system: string;
    handout: string;
  }) {
    const system = this.form.getByRole('combobox', { name: 'ゲームシステム' });
    const option = this.page.getByRole('option', {
      name: values.system,
      exact: true,
    });
    // hydration の前に押したクリックは捨てられ、入れた文字も消える。
    // 選択肢が開くまで押し直し、そのあとでほかの欄を入れる。
    await expect(async () => {
      if ((await system.getAttribute('aria-expanded')) !== 'true')
        await system.click();
      await expect(option).toBeVisible({ timeout: SELECT_OPEN_TIMEOUT_MS });
    }).toPass();
    await option.click();
    await this.textbox('シナリオ名').fill(values.name);
    await this.form
      .getByRole('radiogroup', { name: 'ハンドアウト形式' })
      .locator('label')
      .filter({ hasText: values.handout })
      .click();
  }

  /** 表紙の画像を選び、プレビューが出るまで待つ */
  async selectImage(file: { name: string; mimeType: string; buffer: Buffer }) {
    await this.form.locator('input[type="file"]').setInputFiles(file);
    await this.imagePreview.waitFor({ state: 'visible' });
  }
}
