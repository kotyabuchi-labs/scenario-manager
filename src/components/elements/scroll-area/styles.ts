import { css } from '@/styled-system/css';

/**
 * ScrollArea スタイル
 *
 * ぼかしは mask-image で、スクロールする要素（viewport）の端を透明へ落として表現する。
 * 続きの有無は observeScrollEdges が viewport に付ける data 属性で判定する:
 * - data-can-scroll-up: 上に続きがある
 * - data-can-scroll-down: 下に続きがある
 */
const FADE = 'token(spacing.8)';

// 2層目: スクロールバーの部分は常に不透明にして、バーまでぼかさない
const KEEP_SCROLLBAR = 'linear-gradient(black, black)';

export const root = css({
  display: 'flex',
  flexDirection: 'column',
  minHeight: '0',
});

export const viewport = css({
  // 外枠の高さの上限まで縮み、超えた分をスクロールさせる
  flex: 'auto',
  minHeight: '0',
  // 中の absolute 要素（チェックボックスの隠し input 等）の基準をスクロール要素にし、
  // 外枠を基準にはみ出してページ全体がスクロールするのを防ぐ
  position: 'relative',
  // 外枠で visible にすると、スクロールせずに中身の高さまで伸びる（ページ全体でスクロールさせるとき）
  overflowY: '[var(--scroll-area-overflow-y, auto)]',
  // 縦スクロール専用。横は clip で切る（hidden だと y が visible のときも auto に変わり、
  // ページ全体でスクロールさせたい場面でもスクロール要素になってしまう）
  overflowX: 'clip',
  overscrollBehaviorY: 'contain',
  // スクロールバーと同じ幅の空きを反対側にも取り、中身の左右の余白をそろえる
  // （スクロール要素でないとき＝--scroll-area-overflow-y: visible では効かない）
  scrollbarGutter: 'stable both-edges',
  // マスクは2層。1層目（端のぼかし）は全体、2層目（不透明）は右端のスクロールバーの幅だけに敷く
  maskSize:
    '[100% 100%, var(--scroll-area-scrollbar-mask-width, token(sizes.scrollbar)) 100%]',
  maskPosition: '[0 0, right top]',
  maskRepeat: 'no-repeat',
  // スクロールできる領域はブラウザが Tab で止まる対象にする。そのときのフォーカス表示
  _focusVisible: {
    outline: 'focusRing',
    outlineOffset: '-0.5',
  },
  '&[data-can-scroll-up="true"]': {
    maskImage: `[linear-gradient(to bottom, transparent, black ${FADE}), ${KEEP_SCROLLBAR}]`,
  },
  '&[data-can-scroll-down="true"]': {
    maskImage: `[linear-gradient(to bottom, black calc(100% - ${FADE}), transparent), ${KEEP_SCROLLBAR}]`,
  },
  '&[data-can-scroll-up="true"][data-can-scroll-down="true"]': {
    maskImage: `[linear-gradient(to bottom, transparent, black ${FADE}, black calc(100% - ${FADE}), transparent), ${KEEP_SCROLLBAR}]`,
  },
});

// スクロールバーが中身に重なる環境（observeOverlayScrollbar が判定）では scrollbar-gutter の空きが 0 になる。
// 左右の余白が変わらないよう、空きと同じ幅を中身の側で取る
export const content = css({
  '[data-overlay-scrollbar="true"] > &': {
    paddingInline: '[calc(token(sizes.scrollbar))]',
  },
});

export const viewportWithoutScrollbar = css({
  // biome-ignore lint/plugin: 非表示時に使う none は Panda の scrollbarWidth のトークンにない
  scrollbarWidth: '[none]',
  scrollbarGutter: 'auto',
  '--scroll-area-scrollbar-mask-width': '0px',
  '&::-webkit-scrollbar': { display: 'none' },
});
