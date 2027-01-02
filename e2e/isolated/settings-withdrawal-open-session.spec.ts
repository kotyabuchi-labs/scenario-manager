import { expect, applicationTest as test } from '../fixtures/test';
import { SessionDetailPage } from '../pages/session-detail-page';
import { SettingsPage } from '../pages/settings-page';

test(
  '退会の確認で中止になるセッションを押すと、その詳細へ移り、退会はしない',
  {
    tag: [
      '@case:settings-withdrawal-open-session',
      '@variant:detail',
      '@binding:main',
    ],
  },
  async ({ applicationFixture, asActor }) => {
    const { sessionId } = applicationFixture;
    const page = await (await asActor('creator-only')).newPage();
    const settings = new SettingsPage(page);
    const detail = new SessionDetailPage(page);
    await detail.goto(sessionId);
    const sessionName = await detail.pageTitle.innerText();

    await settings.goto();
    await settings.withdrawButton.click();
    await settings.withdrawDialog
      .getByRole('region', { name: '1件のセッションが中止になります' })
      .getByRole('link')
      .click();

    await expect(page).toHaveURL(`/sessions/${sessionId}`);
    await expect(detail.pageTitle).toHaveText(sessionName);
    await expect(settings.withdrawDialog).toBeHidden();

    // 退会していれば、アプリ設定はログインの案内になり、「ログアウト」が出ない
    await settings.goto();
    await expect(settings.logoutButton).toBeVisible();
    await detail.goto(sessionId);
    await expect(detail.editButton).toBeVisible();
  },
);
