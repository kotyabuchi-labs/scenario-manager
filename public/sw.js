// プッシュ通知を受け取る Service Worker。画面の読み込みには関わらせない（fetch を扱わない）。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
);
