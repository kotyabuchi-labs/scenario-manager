import { css } from '@/styled-system/css';

// PC（lg以上）は四辺に余白を取り、その内側に SideMenu・ヘッダー・メイン領域を置く。
// 余白・ヘッダー高・間隔を変えたら sizes.desktopContentHeight（semanticTokens.ts）も揃える
export const mainLayout_container = css({
  '--mobile-bottom-nav-offset': 'var(--mobile-bottom-nav-height)',
  display: 'flex',
  minH: '[100dvh]',
  bg: 'bg.page',
  // 下のナビが縮んでいる間は、下に固定する帯を縮んだ形のすぐ上まで下げる
  '&:has([data-bottom-nav-collapsed="true"])': {
    '--mobile-bottom-nav-offset': 'var(--mobile-bottom-nav-mini-offset)',
  },
  lg: {
    gap: '6',
    p: '6',
  },
});
export const mainLayout_column = css({
  display: 'flex',
  flexDirection: 'column',
  flex: '1',
  minW: '0',
  // スマホでは一覧・詳細の面を外して地に直接並べる（BrowsePanel の phoneFlatSurface）。
  // 地を面と同じ色にして、PC で面の中に見えていた色のまま表示する。
  // bg.panel は半透明なので、ページ側では重ねない
  mdDown: { bg: 'bg.panel' },
  lg: { gap: '5' },
});
export const mainLayout_content = css({
  flex: '1',
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  pb: { base: '[var(--mobile-bottom-nav-height)]', md: '0' },
});

export const loginProgress_status = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  lineHeight: 'relaxed',
});

export const loginProgress_icon = css({
  animation: 'spin',
  color: 'primary.default',
  fontSize: 'xl',
  flexShrink: '0',
});

export const pushMessageListener_notice = css({ srOnly: true });
