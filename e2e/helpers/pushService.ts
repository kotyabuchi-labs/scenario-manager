import type { BrowserContext } from '@playwright/test';

/**
 * ブラウザのプッシュ通知の登録を、外部の配信サービスにつながずに済む形に差し替える。
 * 登録はこの context の中で、ページを開き直しても残る。
 */
export const stubPushService = async (
  context: BrowserContext,
  browserName: string,
) => {
  await context.addInitScript((endpoint) => {
    const STORAGE_KEY = 'e2e-push-subscribed';
    // 画面を出さない Chromium は、許可を与えても「ブロック中」を返す
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    const subscription = {
      toJSON: () => ({
        endpoint,
        keys: { p256dh: 'BPublicKeyForTest', auth: 'authForTest' },
      }),
      unsubscribe: async () => {
        localStorage.removeItem(STORAGE_KEY);
        return true;
      },
    };
    Object.assign(PushManager.prototype, {
      getSubscription: async () =>
        localStorage.getItem(STORAGE_KEY) === null ? null : subscription,
      subscribe: async () => {
        localStorage.setItem(STORAGE_KEY, 'true');
        return subscription;
      },
    });
  }, `https://push.example.test/${browserName}`);
};
