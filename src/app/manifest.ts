import type { MetadataRoute } from 'next';

// マニフェストはブラウザが CSS を読む前に使うため、トークンを参照できず、既定トーンの色を sRGB の実値で書く。
// biome-ignore lint/plugin: マニフェストの色は CSS 変数を参照できないため、bg.page の実値を書く
const PAGE_BACKGROUND = '#dfe4e0';
// スマホのページの地（bg.page に bg.panel を重ねた色）。起動の画面から本文へ、色を変えずにつなぐ
// biome-ignore lint/plugin: マニフェストの色は CSS 変数を参照できないため、重ねた色の実値を書く
const PHONE_PAGE_BACKGROUND = '#eef0ef';

/** ホーム画面に追加したときの名前・アイコン・起動方法（/manifest.webmanifest として配信） */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'シナプレ管理くん',
    short_name: 'シナプレ管理くん',
    description: 'TRPGセッションを、もっと快適に。',
    lang: 'ja',
    start_url: '/',
    display: 'standalone',
    background_color: PHONE_PAGE_BACKGROUND,
    theme_color: PAGE_BACKGROUND,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
