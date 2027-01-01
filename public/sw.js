// プッシュ通知を受け取る Service Worker。画面の読み込みには関わらせない（fetch を扱わない）。

/** 中身を読めなかったときの通知。何も出さないと、iOS は受け取りの登録を取り消す */
const FALLBACK_MESSAGE = {
  title: 'シナプレ管理くん',
  body: '新しい通知があります。',
  path: '/notifications',
};
/** 見ている画面の返事を待つ時間 */
const VIEWING_REPLY_MS = 1000;

/** 送る側（src/workers/discord-bot/push/message.ts）が渡した中身を読む */
const readMessage = (event) => {
  try {
    const { title, body, path } = event.data.json();
    return [title, body, path].every((value) => typeof value === 'string')
      ? { title, body, path }
      : FALLBACK_MESSAGE;
  } catch {
    return FALLBACK_MESSAGE;
  }
};

/**
 * 届くたびに OS の通知を出さないと、受け取りの登録を取り消すブラウザか（Safari と、iPhone・iPad のすべてのブラウザ）。
 * iPad は Mac と同じ userAgent を名乗り、ホーム画面に追加したアプリでは Safari の名前が付かないことがあるので、
 * 描画の仕組み（WebKit）で見分ける。設定の画面の見分けは src/lib/webPush/pushEnvironment.ts
 */
const mustAlwaysShow = () => {
  const { userAgent } = self.navigator;
  return (
    /iPhone|iPad|iPod/.test(userAgent) ||
    (userAgent.includes('AppleWebKit/') &&
      !/Chrome\/|Chromium\//.test(userAgent))
  );
};

/** 画面に通知が届いたことを知らせ、画面がヘッダーの件数を取り直すと答えたかを返す */
const tellViewer = (client) =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve(true);
    setTimeout(() => resolve(false), VIEWING_REPLY_MS);
    client.postMessage({ type: 'push-received' }, [port2]);
  });

/** 見えている画面のどれかが、ヘッダーの件数で知らせるか */
const isShownByViewer = async () => {
  const clients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });
  const replies = await Promise.all(
    clients
      .filter(({ visibilityState }) => visibilityState === 'visible')
      .map(tellViewer),
  );
  return replies.includes(true);
};

/** ヘッダーの通知に行があるか。リマインダーには無く、画面の件数では気づけない */
const isInHeader = (path) => path.startsWith(FALLBACK_MESSAGE.path);

const receive = async (event) => {
  const { title, body, path } = readMessage(event);
  const isShown = isInHeader(path) && (await isShownByViewer());
  if (isShown && !mustAlwaysShow()) return;
  await self.registration.showNotification(title, {
    body,
    lang: 'ja',
    icon: '/icons/icon-192.png',
    // Android の画面の上端に出る、単色の小さな絵
    badge: '/icons/badge-96.png',
    data: { path },
  });
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener('push', (event) => event.waitUntil(receive(event)));
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // 開いている画面は書きかけのことがあるので、移さずに新しく開く
  event.waitUntil(self.clients.openWindow(event.notification.data.path));
});
