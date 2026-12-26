import { expect } from '@playwright/test';

import { BasePage } from './base-page';

import type { Locator, Page } from '@playwright/test';

/**
 * セッション作成ページのPage Object
 */
export class SessionNewPage extends BasePage {
  readonly sessionNameInput: Locator;
  readonly sessionDescriptionTextarea: Locator;
  readonly additionalPlayersInput: Locator;
  readonly submitButton: Locator;
  private readonly visibilityGroup: Locator;
  private readonly scenarioSearchButton: Locator;

  constructor(page: Page) {
    super(page);
    // ストリーミング中は Suspense の差し込み前の隠し要素（body 直下の div[hidden]）にも
    // 同じフォームが一時的に残るので、表示中の main の中に絞る。
    const main = page.getByRole('main');
    this.sessionNameInput = main.getByRole('textbox', {
      name: 'セッション名',
      exact: true,
    });
    this.sessionDescriptionTextarea = main.getByRole('textbox', {
      name: '募集文',
      exact: true,
    });
    this.additionalPlayersInput = main.getByRole('spinbutton', {
      name: '追加募集人数',
      exact: true,
    });
    this.visibilityGroup = main.getByRole('radiogroup', {
      name: '公開範囲',
      exact: true,
    });
    this.scenarioSearchButton = main.getByRole('button', {
      name: 'シナリオを検索',
      exact: true,
    });
    this.submitButton = main.getByRole('button', {
      name: 'セッションを作成',
      exact: true,
    });
  }

  async goto() {
    await this.navigate('/sessions/new');
  }

  /** 必須フィールドのみ入力する */
  async fillMinimum(name: string, description: string) {
    await this.sessionNameInput.fill(name);
    await this.sessionDescriptionTextarea.fill(description);
  }

  /** 公開範囲を選ぶ */
  async selectVisibility(label: string) {
    await this.visibilityGroup.getByText(label, { exact: true }).click();
    await expect(
      this.visibilityGroup.getByRole('radio', { name: label, exact: true }),
    ).toBeChecked();
  }

  /**
   * ID でシナリオを探して選ぶ。
   * 回せる・持っていると登録していないシナリオも候補に出すため、その絞り込みは外す。
   */
  async selectScenario({ id, name }: { id: string; name: string }) {
    await this.scenarioSearchButton.click();
    const dialog = this.page.getByRole('dialog', { name: 'シナリオを選ぶ' });
    for (const label of ['GMが回せる', 'メンバーが保有'])
      await dialog.getByRole('button', { name: label, exact: true }).click();
    await dialog
      .getByRole('searchbox', { name: 'シナリオIDまたは詳細URLで検索' })
      .fill(id);
    // 開いたときの候補が ID の結果に置き換わってから選ぶ。
    const candidates = dialog
      .getByRole('radiogroup', { name: 'シナリオの候補' })
      .getByRole('radio');
    await expect(candidates).toHaveCount(1);
    await expect(candidates).toContainText(name);
    await candidates.click();
    await expect(candidates).toBeChecked();
    await dialog.getByRole('button', { name: '選択', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  /** 詳細への遷移か入力エラーを待ち、作成画面の new をIDとして読まない。 */
  async submit() {
    await this.submitButton.click();
    await expect
      .poll(
        async () => {
          const pathname = new URL(this.page.url()).pathname;
          const hasNavigated = /^\/sessions\/[0-9A-HJKMNP-TV-Z]{26}$/.test(
            pathname,
          );
          if (hasNavigated) return true;
          return this.page
            .locator('form')
            .getByRole('alert')
            .first()
            .isVisible();
        },
        { message: '作成後の詳細画面かフォームの入力エラーが表示される' },
      )
      .toBe(true);
  }
}
