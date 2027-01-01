import type { Page } from '@playwright/test';

type ShownNotification = {
  title: string;
  body: string;
  icon: string;
  path: string;
};

/** このサイトの Service Worker を登録し、配信サービスを通さずに通知を届ける口を作る。 */
export const installPushReceiver = async (page: Page) => {
  const devtools = await page.context().newCDPSession(page);
  const { promise: registered, resolve } = Promise.withResolvers<string>();
  devtools.on('ServiceWorker.workerRegistrationUpdated', (event) => {
    const [registration] = event.registrations;
    if (registration !== undefined) resolve(registration.registrationId);
  });
  await devtools.send('ServiceWorker.enable');
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  const registrationId = await registered;
  const origin = new URL(page.url()).origin;

  return {
    deliver: (message: { title: string; body: string; path: string }) =>
      devtools.send('ServiceWorker.deliverPushMessage', {
        origin,
        registrationId,
        data: JSON.stringify(message),
      }),
    /** いま出ている OS の通知 */
    shown: (): Promise<ShownNotification[]> =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        const notifications = await registration.getNotifications();
        return notifications.map(({ title, body, icon, data }) => ({
          title,
          body,
          icon: new URL(icon).pathname,
          path: data.path,
        }));
      }),
  };
};
