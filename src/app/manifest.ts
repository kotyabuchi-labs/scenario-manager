import type { MetadataRoute } from 'next';

// ページ背景（bg.page = 既定トーンの mist.150）を sRGB にしたもの。
// マニフェストはブラウザが CSS を読む前に使うため、トークンを参照できず実値を書く。
// biome-ignore lint/plugin: マニフェストの色は CSS 変数を参照できないため、bg.page の実値を書く
const PAGE_BACKGROUND = '#dfe4e0';

/** ホーム画面に追加したときの名前・アイコン・起動方法（/manifest.webmanifest として配信） */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'シナプレ管理くん',
    short_name: 'シナプレ管理くん',
    description: 'TRPGセッションを、もっと快適に。',
    lang: 'ja',
    start_url: '/',
    display: 'standalone',
    background_color: PAGE_BACKGROUND,
    theme_color: PAGE_BACKGROUND,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
