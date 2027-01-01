import { expect, notificationInboxTest as test } from '../fixtures/test';
import { stubPushService } from '../helpers/pushService';
import { SettingsPage } from '../pages/settings-page';

import type { BrowserContext } from '@playwright/test';

/** 同じ利用者の、別々のブラウザでアプリ設定を開く関数を作る。 */
const browserOpener =
  (asActor: (actor: 'applicant') => Promise<BrowserContext>, testId: string) =>
  async (name: string) => {
    const context = await asActor('applicant');
    await stubPushService(context, `${testId}-${name}`);
    const settings = new SettingsPage(await context.newPage());
    await settings.goto();
    await expect(settings.pushControl).not.toHaveAttribute('data-readonly');
    return settings;
  };

test(
  'オンにしたブラウザだけが、アプリ設定を開き直してもオンのまま表示される',
  {
    tag: [
      '@case:settings-push-per-browser',
      '@variant:recipient',
      '@binding:main',
    ],
  },
  async ({ seedNotificationInbox, asActor }, testInfo) => {
    const openBrowser = browserOpener(asActor, testInfo.testId);
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const first = await openBrowser('first');
    const second = await openBrowser('second');
    await expect(first.pushSwitch).not.toBeChecked();
    await expect(second.pushSwitch).not.toBeChecked();

    await test.step('片方でオンにして開き直すと、そのブラウザだけがオン', async () => {
      await first.pushLabel.click();
      await expect(first.pushStatus).toContainText('保存しました');
      await first.goto();
      await expect(first.pushControl).not.toHaveAttribute('data-readonly');
      await expect(first.pushSwitch).toBeChecked();
      await second.goto();
      await expect(second.pushControl).not.toHaveAttribute('data-readonly');
      await expect(second.pushSwitch).not.toBeChecked();
    });

    await test.step('両方をオンにしてから片方をオフにすると、もう片方はオンのまま', async () => {
      await second.pushLabel.click();
      await expect(second.pushStatus).toContainText('保存しました');
      await first.pushLabel.click();
      await expect(first.pushStatus).toContainText('保存しました');
      await first.goto();
      await expect(first.pushControl).not.toHaveAttribute('data-readonly');
      await expect(first.pushSwitch).not.toBeChecked();
      await second.goto();
      await expect(second.pushControl).not.toHaveAttribute('data-readonly');
      await expect(second.pushSwitch).toBeChecked();
    });

    // 届け先が残っていると、fixture は利用者を消せない
    await second.pushLabel.click();
    await expect(second.pushStatus).toContainText('保存しました');
  },
);

test(
  '種類の設定は、開き直しても、オフにしてから戻しても、別のブラウザでも、最後に保存した状態で表示される',
  {
    tag: [
      '@case:settings-push-kind-persists',
      '@variant:recipient',
      '@binding:main',
    ],
  },
  async ({ seedNotificationInbox, asActor }, testInfo) => {
    const openBrowser = browserOpener(asActor, testInfo.testId);
    await seedNotificationInbox({
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
      ],
    });
    const turnOn = async (settings: SettingsPage) => {
      await settings.pushLabel.click();
      await expect(settings.pushStatus).toContainText('保存しました');
      await expect(settings.pushSwitch).toBeChecked();
    };
    const expectSaved = async (settings: SettingsPage) => {
      await expect(settings.pushKind('プレイ動画の登録')).not.toBeChecked();
      await expect(settings.pushKind('参加・招待')).toBeChecked();
    };
    const first = await openBrowser('first');

    await test.step('切り替えて開き直すと、その種類だけがオフのまま', async () => {
      await turnOn(first);
      await expect(first.pushKind('プレイ動画の登録')).toBeChecked();
      await first.push.getByText('プレイ動画の登録', { exact: true }).click();
      await expect(first.pushStatus).toContainText('保存しました');
      await first.goto();
      await expectSaved(first);
    });

    await test.step('プッシュ通知をオフにしてからオンに戻しても、オフのまま', async () => {
      await expect(first.pushControl).not.toHaveAttribute('data-readonly');
      await first.pushLabel.click();
      await expect(first.pushStatus).toContainText('保存しました');
      await expect(first.pushKind('プレイ動画の登録')).toHaveCount(0);
      await first.goto();
      await expect(first.pushControl).not.toHaveAttribute('data-readonly');
      await turnOn(first);
      await expectSaved(first);
    });

    await test.step('別のブラウザでオンにしても、同じ設定で並ぶ', async () => {
      const second = await openBrowser('second');
      await turnOn(second);
      await expectSaved(second);

      // 設定と届け先が残っていると、fixture は利用者を消せない
      await second.push.getByText('プレイ動画の登録', { exact: true }).click();
      await expect(second.pushStatus).toContainText('保存しました');
      await second.pushLabel.click();
      await expect(second.pushSwitch).not.toBeChecked();
      await expect(second.pushStatus).toContainText('保存しました');
      await first.pushLabel.click();
      await expect(first.pushSwitch).not.toBeChecked();
      await expect(first.pushStatus).toContainText('保存しました');
    });
  },
);
