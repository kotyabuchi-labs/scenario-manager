import { isNil } from 'ramda';

import { expect, notificationInboxTest as test } from '../fixtures/test';
import { ISOLATED_BASE_URL } from '../isolatedRuntime';
import { DiscordDmPromptDialog } from '../pages/discord-dm-prompt';
import { NotificationBell } from '../pages/notification-bell';
import { SettingsPage } from '../pages/settings-page';

import type { BrowserContext } from '@playwright/test';

/**
 * Discord の認証は専用環境で通せないので、ログインの受け口（/auth/callback）が残す Cookie を直接入れる。
 * 受け口がこの Cookie を残すことは、受け口の単体テストで確かめる。
 */
const loginWithDiscord = (context: BrowserContext, authUserId: string) =>
  context.addCookies([
    {
      name: 'discord-login',
      value: authUserId,
      url: ISOLATED_BASE_URL,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);

/** 受け手の fixture は通知が1件以上あることを照合するので、確認とは関係のない通知を1件置く。 */
const NOTIFICATION = {
  type: 'APPLICATION_APPROVED',
  isRead: false,
  minutesAgo: 5,
} as const;

const ANSWERS = [
  { caseId: 'dm-prompt-accept', name: '受け取る', enabled: true },
  { caseId: 'dm-prompt-decline', name: '受け取らない', enabled: false },
] as const;

for (const { caseId, name, enabled } of ANSWERS) {
  test(
    `未回答の利用者には次にDiscordでログインしたときに確認が出て、「${name}」と答えると再ログインしても出ない`,
    { tag: [`@case:${caseId}`, '@variant:recipient', '@binding:main'] },
    async ({ seedNotificationInbox, actors, asActor }) => {
      await seedNotificationInbox({ notifications: [NOTIFICATION] });
      const context = await asActor('applicant');
      const { authUserId } = actors.applicant.identity;
      if (isNil(authUserId)) throw new Error('操作者の Auth ID がありません。');
      const page = await context.newPage();
      const prompt = new DiscordDmPromptDialog(page);
      const settings = new SettingsPage(page);
      // ベルの取得は画面が動き始めてから走るので、終わっていれば確認も出そろっている
      const header = new NotificationBell(page);

      await test.step('ログインしたままなら、別の画面を開いても再読み込みしても出ない', async () => {
        await header.loadSummary(() => page.goto('/scenarios'));
        await expect(prompt.dialog).toBeHidden();
        await header.loadSummary(() => page.goto('/home'));
        await expect(prompt.dialog).toBeHidden();
        await header.loadSummary(() => page.reload());
        await expect(prompt.dialog).toBeHidden();
      });

      await test.step('Discordでログインすると自動で開き、2つの答えを選べる', async () => {
        await loginWithDiscord(context, authUserId);
        await page.goto('/home');
        await expect(prompt.question).toBeFocused();
        await expect(prompt.button('受け取る')).toBeVisible();
        await expect(prompt.button('受け取らない')).toBeVisible();
      });

      await test.step('答えると閉じ、再ログインしても出ない', async () => {
        await prompt.button(name).click();
        await expect(prompt.dialog).toBeHidden();

        await loginWithDiscord(context, authUserId);
        await header.loadSummary(() => page.goto('/home'));
        await expect(prompt.dialog).toBeHidden();
      });

      await test.step('答えはアプリ設定のスイッチに出る', async () => {
        await header.loadSummary(() => settings.goto());
        await expect(prompt.dialog).toBeHidden();
        await expect(settings.discordDmSwitch).toBeChecked({
          checked: enabled,
        });
      });
    },
  );
}

test(
  '確認を開いたまま別のタブでログアウトして答えると、保存しなかったことを知らせ、閉じると未ログインの画面になる',
  {
    tag: ['@case:dm-prompt-signed-out', '@variant:recipient', '@binding:main'],
  },
  async ({ seedNotificationInbox, actors, asActor }) => {
    await seedNotificationInbox({ notifications: [NOTIFICATION] });
    const context = await asActor('applicant');
    const { authUserId } = actors.applicant.identity;
    if (isNil(authUserId)) throw new Error('操作者の Auth ID がありません。');
    // ログアウトするタブは、確認が出る前に開いておく
    const otherTab = await context.newPage();
    const settings = new SettingsPage(otherTab);
    await new NotificationBell(otherTab).loadSummary(() => settings.goto());

    await loginWithDiscord(context, authUserId);
    // ホームは未ログインでは開けず、ほかの画面は開いたままヘッダーだけが変わる
    const homeTab = await context.newPage();
    const homePrompt = new DiscordDmPromptDialog(homeTab);
    await homeTab.goto('/home');
    await expect(homePrompt.question).toBeFocused();
    const listTab = await context.newPage();
    const listPrompt = new DiscordDmPromptDialog(listTab);
    await listTab.goto('/scenarios');
    await expect(listPrompt.question).toBeFocused();

    await otherTab
      .getByRole('button', { name: 'ログアウト', exact: true })
      .click();
    await expect(otherTab).toHaveURL((url) => url.pathname === '/');
    expect(
      (await context.cookies()).filter(({ name }) => name === 'discord-login'),
    ).toEqual([]);

    for (const prompt of [homePrompt, listPrompt]) {
      await prompt.button('受け取る').click();
      await expect(prompt.dialog.getByRole('alert')).toHaveText(
        'ログインの状態が変わったため、保存しませんでした',
      );
      await prompt.button('閉じる').click();
      await expect(prompt.dialog).toBeHidden();
    }
    await expect(homeTab).toHaveURL((url) => url.pathname === '/');
    await expect(listTab).toHaveURL((url) => url.pathname === '/scenarios');
    await expect(
      listTab
        .getByRole('banner')
        .getByRole('button', { name: /ログイン/ })
        .filter({ visible: true }),
    ).toBeVisible();
  },
);
