import { expect, type Page } from '@playwright/test';

/** 開いたログインの案内を「あとで」で閉じ、閉じ終わるまで待つ。 */
export const closeLoginPrompt = async (page: Page) => {
  const prompt = page.getByRole('dialog', {
    name: 'ログイン / 新規登録',
    exact: true,
  });
  await expect(prompt).toBeVisible({ timeout: 15_000 });
  await prompt.getByRole('button', { name: 'あとで', exact: true }).click();
  await expect(prompt).toBeHidden();
};
