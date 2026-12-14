import { css } from '@/styled-system/css';

export const shell = css({
  containerType: 'inline-size',
  containerName: 'two-pane-shell',
  display: 'flex',
  flex: '1',
  flexDirection: 'column',
  minWidth: '0',
  bg: 'bg.page',
  // スマホでは一覧・詳細の面を外して地に直接並べる（BrowsePanel の phoneFlatSurface）。
  // 地を面と同じ色にして、PC で面の中に見えていた色のまま表示する。
  // bg.panel は半透明なので、外枠の bg.page の上に1枚だけ重ねる
  mdDown: { bg: 'bg.panel' },
});

export const grid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '6',
  width: 'full',
  minWidth: '0',
});

export const twoPaneGrid = css({
  // 一覧（ScenarioListPanel の layout）と同じ列幅・間隔にし、外周の余白は取らない。
  // 一覧と詳細を行き来しても、左の列と右の面の位置が変わらない。
  // 1072px は TwoPaneStateProvider の幅判定とそろえる。
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
    gap: '5',
  },
});

export const listPane = css({
  position: 'relative',
  minWidth: '0',
});

// 一覧単独表示。PC（lg 以上）はアプリ外枠の余白の内側にパネルをそのまま置くので余白なし。
// それより狭い画面は外枠に余白がないため、パネルの周りに余白を取る。
export const singleListPane = css({
  p: '6',
  lg: { p: '0' },
});

export const listPaneWithDetail = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': {
    display: 'block',
  },
});

export const detailPane = css({
  position: 'relative',
  minWidth: '0',
});

export const detailPaneHidden = css({
  display: 'none',
});

export const detailPaneVisible = css({
  display: 'block',
});

// 詳細のスクロール領域。2ペインのときだけペイン内でスクロールし、
// 狭い画面ではページ全体でスクロールさせる（目次の sticky をページに対して効かせる）
export const detailScrollArea = css({
  '--scroll-area-overflow-y': 'visible',
  '@container two-pane-shell (min-width: 1072px)': {
    '--scroll-area-overflow-y': 'auto',
    maxHeight: 'desktopContentHeight',
    // ScrollArea は左右にスクロールバー幅の空きを取る。左の空きだけペイン間の間隔へはみ出させて
    // 詳細の面を列の左端にそろえ、右の空き（スクロールバー）は列の内側に残す
    ml: '[calc(token(sizes.scrollbar) * -1)]',
  },
});

// 狭い画面ではページ全体でスクロールするので、外周の余白をここで取る。広い画面は余白なし（一覧と揃える）
export const detailScrollViewport = css({
  px: '6',
  py: '6',
  '@container two-pane-shell (min-width: 1072px)': {
    px: '0',
    py: '0',
  },
});
