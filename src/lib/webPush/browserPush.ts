import { isNil } from 'ramda';

import { VAPID_PUBLIC_KEY } from './vapidPublicKey';

const SERVICE_WORKER_URL = '/sw.js';

/** ブラウザに、プッシュ通知の登録が残っているか。 */
export const isBrowserSubscribed = async () => {
  const registration =
    await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  if (isNil(registration)) return false;
  return !isNil(await registration.pushManager.getSubscription());
};

/** ブラウザの登録を取り消す。登録が無ければ何もしない。 */
const unsubscribeBrowser = async () => {
  const registration =
    await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  if (isNil(registration)) return;
  const subscription = await registration.pushManager.getSubscription();
  if (isNil(subscription)) return;
  await subscription.unsubscribe();
};

/** ブラウザの登録を取り消す。残っても、次にアプリ設定を開いたときに取り消すので、失敗は無視する。 */
export const discardBrowserSubscription = async () => {
  try {
    await unsubscribeBrowser();
  } catch {
    // 上のとおり、次に開いたときに取り消す
  }
};

/** ブラウザをプッシュ通知に登録し、届け先と鍵を返す。ブラウザが届け先か鍵を返さなければ null */
export const subscribeBrowser = async () => {
  await navigator.serviceWorker.register(SERVICE_WORKER_URL);
  // 前の登録が別の公開鍵で残っていると、新しく登録できない
  await unsubscribeBrowser();
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: VAPID_PUBLIC_KEY,
  });
  const { endpoint, keys } = subscription.toJSON();
  const p256dh = keys?.p256dh;
  const auth = keys?.auth;
  return isNil(endpoint) || isNil(p256dh) || isNil(auth)
    ? null
    : { endpoint, keys: { p256dh, auth } };
};
