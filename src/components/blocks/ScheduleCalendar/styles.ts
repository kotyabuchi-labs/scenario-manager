import { css, cva } from '@/styled-system/css';

// カレンダー全体のルート
export const calendar_root = css({
  p: '0',
  display: 'block',
  userSelect: 'none',
  width: 'full',
});

// 月グリッドのコンテナ
export const calendar_months = css({
  display: 'flex',
  flexDir: 'column',
  gap: '3',
  width: 'full',
});

// 1か月分のラッパー
// navLayout="around" では prev / caption / next / table が兄弟になるため、
// 1行目に月移動+caption、2行目にtableを配置する。
export const calendar_month = css({
  display: 'grid',
  gridTemplateColumns: '[40px_minmax(0,1fr)_40px]',
  gridTemplateRows: '[auto_auto]',
  rowGap: '2',
  columnGap: '2',
  alignItems: 'center',
  width: 'full',
});

// 月キャプション（月名 + ナビゲーション）
export const calendar_month_caption = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '2',
  py: '1',
  gridColumn: '[2]',
  gridRow: '[1]',
});

// キャプションラベル（月・年テキスト）
export const calendar_caption_label = css({
  fontSize: 'xl',
  fontWeight: 'bold',
  color: 'text.title',
  textAlign: 'center',
});

// ナビゲーションバー
export const calendar_nav = css({
  display: 'contents',
});

// ナビゲーションボタン（前月・次月）
export const calendar_navButton = css({
  gridRow: '[1]',
  '&[aria-label="前の月"]': {
    gridColumn: '[1]',
    justifySelf: 'start',
  },
  '&[aria-label="次の月"]': {
    gridColumn: '[3]',
    justifySelf: 'end',
  },
});

// 曜日ヘッダーの行
export const calendar_weekdays = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  mb: '2',
});

// 曜日ヘッダーのセル
export const calendar_weekday = css({
  h: '7',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 'xs',
  color: 'text.secondary',
  fontWeight: 'semibold',
  '&:nth-child(1)': {
    color: 'error.text',
  },
  '&:nth-child(7)': {
    color: 'info.text',
  },
});

// 週行グループ
export const calendar_weeks = css({
  display: 'flex',
  flexDir: 'column',
  gap: '1',
});

// 週の行
export const calendar_week = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  gap: '1',
});

// 月グリッド（table要素）
export const calendar_month_grid = css({
  borderCollapse: 'separate',
  borderSpacing: '0',
  width: 'full',
  tableLayout: 'fixed',
  gridColumn: '[1 / 4]',
  gridRow: '[2]',
});

// 日付セルのラッパー（td要素）
export const calendar_day = css({
  minH: { base: '16', sm: '20' },
  display: 'flex',
  '&[aria-selected="true"] > button': {
    borderColor: 'border.focus',
  },
});

// 日付ボタン（button要素）
export const calendar_dayButton = css({
  w: 'full',
  minW: '0',
  display: 'flex',
  flexDir: 'column',
  alignItems: 'flex-start',
  justifyContent: 'flex-start',
  gap: '1',
  p: { base: '1', sm: '1.5' },
  rounded: 'lg',
  borderWidth: 'thin',
  borderStyle: 'solid',
  borderColor: 'transparent',
  cursor: 'pointer',
  color: 'text.body',
  textAlign: 'start',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  _hover: {
    shadow: 'card.default',
  },
  _focusVisible: {
    outline: 'focusRing',
    outlineOffset: '0.5',
  },
});

export const calendar_emptyDay = css({ bg: 'bg.sunken' });

export const calendarLevel = cva({
  variants: {
    level: {
      0: { bg: 'bg.cardHover' },
      1: { bg: 'bg.subtle' },
      2: { bg: 'primary.subtle' },
      3: { bg: 'primary.subtleStrong' },
    },
  },
});

export const calendar_dayNumber = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  lineHeight: 'tight',
});

export const calendar_lines = css({
  display: 'flex',
  flexDir: 'column',
  alignItems: 'flex-start',
  gap: '0.5',
  maxW: 'full',
});

export const calendar_line = css({
  display: 'block',
  maxW: 'full',
  px: '1',
  rounded: 'sm',
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
  fontSize: 'xs',
  fontWeight: 'semibold',
  lineHeight: 'tight',
  truncate: true,
});

export const calendar_caption = css({
  mt: 'auto',
  fontSize: 'xs',
  lineHeight: 'tight',
  overflowWrap: 'anywhere',
});

// 今日の日付セル
export const calendar_today = css({
  '& button [data-day-number]': {
    fontWeight: 'bold',
    textDecoration: 'underline',
  },
});

// 無効日の日付セル
export const calendar_disabled = css({
  opacity: 'muted',
  cursor: 'not-allowed',
  pointerEvents: 'none',
});

// 月外の日付
export const calendar_outside = css({
  visibility: 'visible',
  '& button': {
    bg: 'transparent',
    color: 'text.placeholder',
    pointerEvents: 'none',
  },
});

// シェブロン（非表示 - ボタン内のデフォルトSVGを使わないため）
export const calendar_chevron = css({
  display: 'none',
});

/** @internal Story だけで使う */
export const calendar_storyContainer = css({
  maxW: 'breakpoint-sm',
  mx: 'auto',
  p: '6',
  bg: 'bg.page',
});
