import { css, cva } from '@/styled-system/css';

// regular: 通知の画面の一覧。compact: ベルのパネル（モックの .nrow）
export const notificationRow_content = cva({
  base: {
    display: 'grid',
    gridTemplateColumns: '[auto minmax(0, 1fr) auto]',
    alignItems: 'start',
    rowGap: '1',
    color: 'text.title',
    textDecoration: 'none',
    rounded: '2xl',
  },
  variants: {
    linked: {
      true: {
        _hover: { bg: 'bg.hover' },
        _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
      },
    },
    density: {
      regular: { columnGap: '3.5', px: '4', py: '3.5' },
      compact: { columnGap: '3', px: '3', py: '2.5' },
    },
  },
});

// 種類ごとの地の色（モックの types の bg）。青=手続きを求める、緑=うまく進んだ、中立=そのほか
export const notificationRow_icon = cva({
  base: {
    // 種類と1行目の2行にまたがり、その上下中央に置く
    gridColumn: '1',
    gridRow: '1 / span 2',
    alignSelf: 'center',
    rounded: 'full',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'text.body',
  },
  variants: {
    density: {
      // アイコンの大きさは文字の大きさに従う（モック: 画面は16、パネルは15）
      regular: { w: '9', h: '9', fontSize: 'md' },
      compact: { w: '8', h: '8', fontSize: 'sm-plus' },
    },
    tone: {
      info: { bg: 'info.subtle' },
      success: { bg: 'success.subtle' },
      neutral: { bg: 'bg.muted' },
    },
  },
});

// 中の行を親の grid に直接並べる（アイコンを上2行の中央に置くため）
export const notificationRow_body = css({
  display: 'contents',
  '& > *': { gridColumn: '[2 / -1]', minW: '0' },
  // 種類の行だけは、右の列に時刻が入る
  '& > :first-child': { gridColumn: '2' },
});

export const notificationRow_kind = cva({
  base: { fontWeight: 'semibold', color: 'text.secondary' },
  variants: {
    density: { regular: { fontSize: 'xs' }, compact: { fontSize: 'xs-minus' } },
  },
});

// 未読は太く、既読は普通の太さにする。パネルでは2行で切る
export const notificationRow_title = cva({
  base: { lineHeight: 'normal' },
  variants: {
    density: {
      regular: { fontSize: 'sm-plus' },
      compact: { fontSize: 'xs-plus', lineClamp: '2' },
    },
    unread: {
      true: { fontWeight: 'bold' },
      false: { fontWeight: 'medium' },
    },
  },
});

// コメントの本文は先頭だけを1行で出す（notifications.display.feedback-comment）。
// 断られた理由は通知のほかに読める場所が無いので、折り返して全文を出す
export const notificationRow_detail = cva({
  base: { fontSize: 'xs-plus', lineHeight: 'relaxed', color: 'text.body' },
  variants: {
    full: {
      true: { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' },
      false: { truncate: true },
    },
  },
});

// 右上に、時刻と未読の点を横に並べる。1行目からは右端まで使う
export const notificationRow_meta = css({
  gridColumn: '3',
  gridRow: '1',
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
});

export const notificationRow_time = cva({
  base: { color: 'text.secondary' },
  variants: {
    density: { regular: { fontSize: 'xs' }, compact: { fontSize: 'xs-minus' } },
  },
});

export const notificationRow_unread = css({
  // 中の読み上げの文字の基準。無いと、スクロールする面の外に出て画面が縦に伸びる
  position: 'relative',
  w: '2',
  h: '2',
  rounded: 'full',
  bg: 'primary.default',
});

export const notificationRow_srOnly = css({ srOnly: true });

// 消えるときは、下から上へ高さを縮めて閉じる。時間は useLeavingRows の LEAVE_DURATION_MS とそろえる
export const notificationRow_item = cva({
  variants: {
    isLeaving: {
      true: {
        display: 'grid',
        overflow: 'hidden',
        animationName: 'collapseUp',
        animationDuration: 'slow',
        animationTimingFunction: 'ease-out',
        animationFillMode: 'forwards',
        _motionReduce: { display: 'none' },
      },
    },
  },
});
