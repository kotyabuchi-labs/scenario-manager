import { css, cva } from '@/styled-system/css';

// PandaCSS が静的抽出できるよう、コンテナクエリのキーはリテラルで書く。
// 設定をシートで開くかの判定は編集の面の幅で行う。shell が 768px のとき、周りの余白を除いて 720px になる。
export const SIDE_BY_SIDE_MIN_WIDTH = 720;

export const srOnly = css({ srOnly: true });

export const hint = css({
  color: 'text.secondary',
  fontSize: 'xs',
  lineHeight: 'relaxed',
});

/** 一覧と編集の面。狭い幅ではどちらか片方だけを出す */
export const pane = cva({
  base: {
    display: 'grid',
    minW: '0',
    minH: '0',
  },
  variants: {
    isHiddenWhenNarrow: {
      true: {
        display: 'none',
        '@container two-pane-shell (min-width: 1072px)': { display: 'grid' },
      },
    },
  },
});

/** 狭い幅の編集の面では一覧の見出しが消えるので、読み上げ用に置く */
export const narrowHeading = css({
  srOnly: true,
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const narrowOnly = css({
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

const backLinkBase = {
  display: 'inline-flex',
  alignItems: 'center',
  justifySelf: 'start',
  gap: '1.5',
  minH: '9',
  borderRadius: 'sm',
  color: 'text.body',
  fontSize: 'sm',
  textDecoration: 'none',
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing' },
} as const;

export const backLink = css(backLinkBase);

// ------------------------------------------------------------
// 一覧
// ------------------------------------------------------------

export const list = css({
  display: 'grid',
  alignContent: 'start',
  gap: '3.5',
});

export const list_header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2.5',
});

export const list_title = css({
  color: 'text.title',
  fontSize: '2xl',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
  borderRadius: 'sm',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const list_groupTitle = css({
  mt: '1.5',
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const list_items = css({
  display: 'grid',
  gap: '1',
});

export const list_item = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  px: '3',
  py: '3',
  borderRadius: '2xl',
  bg: 'bg.card',
  color: 'text.title',
  textDecoration: 'none',
  transitionProperty: 'background',
  transitionDuration: 'fast',
  _hover: { bg: 'bg.cardHover' },
  _focusVisible: { outline: 'focusRing' },
  '@container two-pane-shell (min-width: 1072px)': {
    bg: 'transparent',
    _hover: { bg: 'bg.hover' },
    _currentPage: { bg: 'bg.card' },
  },
});

export const list_itemText = css({
  display: 'grid',
  flex: '1',
  minW: '0',
  gap: '0.5',
  overflowWrap: 'anywhere',
});

export const list_itemName = css({
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

/** 押すと別の画面へ移る狭い幅だけ、行の右端に出す */
export const list_itemArrow = css({
  flexShrink: '0',
  color: 'icon.muted',
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const list_preset = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  ps: '3',
  pe: '2',
  py: '2',
});

export const list_empty = css({
  display: 'grid',
  gap: '1',
  px: '3.5',
  py: '3.5',
  borderRadius: '2xl',
  bg: 'bg.card',
  color: 'text.body',
  fontSize: 'sm',
});

export const list_limit = css({
  px: '3.5',
  py: '3',
  borderRadius: '2xl',
  bg: 'bg.card',
  color: 'text.body',
  fontSize: 'xs',
  lineHeight: 'relaxed',
});

// ------------------------------------------------------------
// 編集
// ------------------------------------------------------------

export const form = css({
  display: 'grid',
  gap: '5',
});

export const editor_backLink = css({
  ...backLinkBase,
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const editor_header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '3',
});

export const editor_title = css({
  color: 'text.title',
  fontSize: '2xl-plus',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
});

/** スマホでは戻るリンクと見出しだけで伝わるので、削除のボタンの文言を短くする */
export const editor_deleteTarget = css({ mdDown: { display: 'none' } });

export const editor_name = css({
  maxW: 'contentWidth.form',
});

export const columns = css({
  display: 'grid',
  alignItems: 'start',
  gap: '5',
  '@container two-pane-shell (min-width: 768px)': {
    gridTemplateColumns: 'minmax(0, 1fr) 300px',
  },
  '@container two-pane-shell (min-width: 1400px)': {
    gridTemplateColumns: 'minmax(0, 1fr) 400px',
  },
});

export const columns_main = css({
  display: 'grid',
  gap: '5',
  minW: '0',
});

const surface = {
  minW: '0',
  display: 'grid',
  gap: '3.5',
  p: { base: '4', md: '5' },
  borderRadius: '3xl',
  bg: 'bg.card',
} as const;

export const columns_settings = css({
  ...surface,
  '@container two-pane-shell (max-width: 767.98px)': { display: 'none' },
});

export const section = css(surface);

export const section_header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  columnGap: '3',
  rowGap: '1.5',
});

export const section_title = css({
  color: 'text.title',
  fontSize: 'xl',
  fontWeight: 'semibold',
  overflowWrap: 'anywhere',
});

export const category = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '1.5',
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const category_note = css({
  color: 'text.secondary',
  fontWeight: 'normal',
});

export const rows = css({
  display: 'grid',
  gap: '1.5',
  md: {
    ms: '2.5',
    ps: '4',
    borderInlineStartWidth: 'thin',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: 'border.subtle',
  },
});

export const row = css({
  display: 'flex',
  alignItems: 'center',
  minW: '0',
  pe: '1',
  borderRadius: 'xl-plus',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'transparent',
  bg: 'bg.subtle',
  '&[data-selected]': { borderColor: 'primary.text', bg: 'bg.cardHover' },
  // 動かしている行は、手前に浮く面として影で示す
  '&[data-dragging]': { bg: 'bg.raised', boxShadow: 'card.default' },
});

export const row_handle = css({
  display: 'grid',
  placeItems: 'center',
  alignSelf: 'stretch',
  flexShrink: '0',
  w: '9',
  color: 'icon.muted',
  cursor: 'grab',
  // 指でつまんだときに、画面のスクロールと取り合わない
  touchAction: 'none',
  _active: { cursor: 'grabbing' },
});

export const row_select = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  flex: '1',
  minW: '0',
  minH: '12',
  columnGap: '2.5',
  rowGap: '1',
  px: '1.5',
  py: '1.5',
  borderRadius: 'xl',
  textAlign: 'start',
  cursor: 'pointer',
  _focusVisible: { outline: 'focusRing' },
});

export const row_name = css({
  display: 'flex',
  alignItems: 'center',
  minW: '0',
  gap: '2',
});

export const row_nameText = css({
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
  overflowWrap: 'anywhere',
});

export const row_kind = css({
  flexShrink: '0',
  color: 'icon.default',
});

export const row_labels = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1',
});

export const addRow = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
});

export const count = css({
  ms: 'auto',
  color: 'text.secondary',
  fontSize: 'xs',
  '&[data-invalid]': { color: 'error.text', fontWeight: 'semibold' },
});

export const preview_count = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  color: 'text.body',
  fontSize: 'sm',
});

export const preview_countInput = css({ w: '20' });

export const preview_list = css({ display: 'grid' });

export const preview_item = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  minW: '0',
  py: '2',
  '&:not(:last-child)': {
    borderBottomWidth: 'hairline',
    borderBottomStyle: 'solid',
    borderBottomColor: 'border.subtle',
  },
});

export const preview_access = css({
  ms: 'auto',
  ps: '2',
  color: 'text.secondary',
  fontSize: 'xs',
  textAlign: 'end',
});

export const settings = css({
  display: 'grid',
  gap: '5',
});

export const settings_group = css({
  display: 'grid',
  gap: '2',
});

export const settings_label = css({
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const position = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
});

export const position_text = css({
  flex: '1',
  color: 'text.body',
  fontSize: 'sm',
});
