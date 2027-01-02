import { expect, type Page } from '@playwright/test';

/** 共通レイアウトの外枠の Story を、動きを止めて開く。 */
export const openShell = async (
  page: Page,
  story: string,
  viewport: { width: number; height: number },
) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(viewport);
  await page.goto(
    `/iframe.html?id=layouts-mainlayoutcontent--${story}&viewMode=story`,
  );
  // ダイアログを開いた状態で始まる Story では、後ろの画面が role で探せない
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.sb-errordisplay')).toBeHidden();
};

export const getQuickActions = (page: Page) =>
  page.getByRole('region', { name: 'クイック操作', exact: true });

/** 閉じているときの、クイック操作を開く丸いボタン */
export const getMenuButton = (page: Page) =>
  page.getByRole('button', { name: 'メニューを開く', exact: true });

/** クイック操作を開いて、その中の操作を1つ選ぶ。 */
export const chooseQuickAction = async (page: Page, name: string) => {
  await getMenuButton(page).click({ timeout: 30_000 });
  await getQuickActions(page)
    .getByRole('button', { name, exact: true })
    .click();
  await expect(getQuickActions(page)).toBeHidden();
};
