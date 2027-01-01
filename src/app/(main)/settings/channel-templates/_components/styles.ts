import { css, cva } from '@/styled-system/css';

// PandaCSS が静的抽出できるよう、コンテナクエリのキーはリテラルで書く。
// 設定をシートで開くかの判定は編集の面の幅で行う。shell が 768px のとき、周りの余白を除いて 720px になる。
export const SETTINGS_PANEL_MIN_WIDTH = 720;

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

/** 設定をシートで開く幅（スマホ）では出さない */
export const wideOnly = css({
  '@container two-pane-shell (max-width: 767.98px)': { display: 'none' },
});

/** スマホでは指で押しやすい高さにする */
export const touchButton = css({
  '@container two-pane-shell (max-width: 767.98px)': {
    h: 'control.md',
    borderRadius: 'control.md',
  },
});

export const divider = css({
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.divider',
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

export const backLink = css({
  ...backLinkBase,
  '@container two-pane-shell (min-width: 1072px)': { px: '1.5' },
});

// ------------------------------------------------------------
// 一覧
// ------------------------------------------------------------

export const list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
  // 新しく作るボタンを下端に置けるよう、面の高さから上下の余白（12px × 4）を引いた高さまで伸ばす
  '@container two-pane-shell (min-width: 1072px)': {
    minH: '[calc(token(sizes.desktopContentHeight) - token(spacing.12))]',
  },
});

export const list_header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2.5',
  '@container two-pane-shell (min-width: 1072px)': { px: '1.5' },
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
  '@container two-pane-shell (min-width: 1072px)': { px: '1.5' },
});

export const list_items = css({
  display: 'grid',
  gap: '2',
  '@container two-pane-shell (min-width: 1072px)': { gap: '1' },
});

// 一覧だけを出す幅では1件ずつカードにし、編集と並べる幅では面に直接並べる
const listCard = {
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  px: '4',
  borderRadius: '2xl-plus',
  bg: 'bg.card',
  color: 'text.title',
} as const;

const listRow = { px: '3', borderRadius: '2xl', bg: 'transparent' } as const;

export const list_item = css({
  ...listCard,
  py: '3.5',
  transitionProperty: 'background',
  transitionDuration: 'fast',
  _hover: { bg: 'bg.cardHover' },
  _focusVisible: { outline: 'focusRing' },
  '@container two-pane-shell (min-width: 1072px)': {
    ...listRow,
    py: '3',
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
  fontSize: 'sm-plus',
  fontWeight: 'semibold',
  '@container two-pane-shell (min-width: 1072px)': { fontSize: 'sm' },
});

/** 押すと別の画面へ移る狭い幅だけ、行の右端に出す */
export const list_itemArrow = css({
  flexShrink: '0',
  color: 'icon.muted',
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const list_preset = css({
  ...listCard,
  pe: '3',
  py: '3',
  '@container two-pane-shell (min-width: 1072px)': {
    ...listRow,
    pe: '2',
    py: '2.5',
  },
});

export const list_empty = css({
  px: '4',
  py: '4',
  borderWidth: 'hairline',
  borderStyle: 'dashed',
  borderColor: 'border.control',
  borderRadius: '2xl',
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

/** 編集と並べる幅では、面のいちばん下に置く */
export const list_new = css({
  display: 'grid',
  gap: '2',
  '@container two-pane-shell (min-width: 1072px)': { order: '1', mt: 'auto' },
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

/** 編集の面と、その手前に重ねる設定の面を入れる枠 */
export const editorPane = css({ position: 'relative' });

export const form = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '5',
});

export const editor_backLink = css({
  ...backLinkBase,
  '@container two-pane-shell (min-width: 768px)': { gridColumn: '1 / -1' },
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

// 戻るリンク・見出し・名前・削除を並べる。スマホでは見出しを読み上げだけにして、戻ると削除を1段目に置く
export const editor_header = css({
  position: 'relative',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  columnGap: '4',
  rowGap: '3.5',
  '@container two-pane-shell (min-width: 768px)': { rowGap: '2' },
});

export const editor_title = css({
  color: 'text.title',
  fontSize: '2xl-plus',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
  '@container two-pane-shell (max-width: 767.98px)': { srOnly: true },
});

/** 見出しと「共有中」の札。スマホでは見出しを読み上げ用にし、札だけを名前の上に出す */
export const editor_titleRow = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  gridColumn: '1 / -1',
  '@container two-pane-shell (max-width: 767.98px)': { display: 'contents' },
});

export const editor_sharedBadge = css({
  gridColumn: '1 / -1',
  justifySelf: 'start',
});

export const editor_actions = css({
  display: 'flex',
  gap: '2',
  gridColumn: '2',
  // 名前の欄の下端にそろえる
  alignSelf: 'end',
  '@container two-pane-shell (max-width: 767.98px)': { gridRow: '1' },
  // 戻るリンクと並ばない幅では、次の段に置く
  '@container two-pane-shell (max-width: 339.98px)': {
    gridColumn: '1 / -1',
    gridRow: '2',
    justifySelf: 'end',
  },
});

export const editor_name = css({
  gridColumn: '1',
  '@container two-pane-shell (max-width: 767.98px)': { gridColumn: '1 / -1' },
  '@container two-pane-shell (min-width: 768px)': { maxW: 'lg' },
});

const surface = {
  p: '4',
  borderRadius: '3xl',
  bg: 'bg.card',
} as const;

const wideSurface = { ...surface, p: '6' } as const;

/** 並びと見本。スマホでは面で囲まず、行と見本をそれぞれのカードにする */
export const channelsAndPreview = css({
  display: 'grid',
  gap: '3.5',
  minW: '0',
  '@container two-pane-shell (min-width: 768px)': {
    ...wideSurface,
    gap: '4.5',
  },
});

/** 編集の面の右側に、保存の段も含めて手前に重ねる。中の面だけを押せるようにする */
export const settingsPanel_positioner = css({
  position: 'absolute',
  insetY: '0',
  right: '0',
  zIndex: 'localOverlay',
  w: 'dialogWidth.sm',
});

// 編集の面が画面より長い幅（一覧と並べない幅）では、画面の高さに収めて、ページを動かしてもついてこさせる
export const settingsPanel = css({
  position: 'sticky',
  top: '6',
  display: 'flex',
  flexDirection: 'column',
  h: '[min(100%, token(sizes.desktopContentHeight))]',
  borderRadius: '3xl-plus',
  bg: 'bg.raised',
  boxShadow: 'card.hover',
  outline: 'none',
  overflow: 'hidden',
  animationDuration: 'normal',
  _open: {
    animationName: 'slideInFromRight',
    animationTimingFunction: 'standardOut',
  },
  _closed: {
    animationName: 'fadeOut',
    animationTimingFunction: 'standardIn',
  },
});

export const settingsPanel_header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2.5',
  flexShrink: '0',
  px: '6',
  pt: '5',
  pb: '2',
});

export const settingsPanel_body = css({ flex: '1', minH: '0' });

// 左右は、ScrollArea が取るスクロールバーの幅の空き（12px）と合わせて見出しにそろえる。
// 下は、画面右下に固定した FAB が「上へ」「下へ」に重ならない高さを空ける
export const settingsPanel_viewport = css({ px: '3', pt: '2', pb: '20' });

export const channels = css({ display: 'grid', gap: '3.5', minW: '0' });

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
  '@container two-pane-shell (max-width: 767.98px)': {
    mt: '1',
    fontSize: 'lg',
  },
});

export const category = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
  px: '1',
  py: '1.5',
  color: 'text.body',
  fontSize: 'xs-plus',
  fontWeight: 'bold',
});

export const rows = css({
  display: 'grid',
  gap: '1.5',
  '@container two-pane-shell (min-width: 768px)': {
    ms: '2.5',
    ps: '4',
    borderInlineStartWidth: 'thin',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: 'border.divider',
  },
});

export const row = css({
  display: 'flex',
  alignItems: 'center',
  minW: '0',
  p: '1',
  borderRadius: '2xl',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'transparent',
  bg: 'bg.card',
  // 動かしている行は、手前に浮く面として影と線で示す
  '&[data-dragging]': {
    borderColor: 'primary.text',
    bg: 'bg.raised',
    boxShadow: 'card.default',
  },
  '@container two-pane-shell (min-width: 768px)': {
    gap: '1',
    pe: '1.5',
    borderRadius: 'xl-plus',
    bg: 'bg.sunken',
    // 右に設定を重ねている間だけ、どの行の設定かを示す
    '&[data-editing]': { borderColor: 'primary.text', bg: 'bg.cardHover' },
  },
});

export const row_handle = css({
  display: 'grid',
  placeItems: 'center',
  alignSelf: 'stretch',
  flexShrink: '0',
  w: '9',
  '@container two-pane-shell (min-width: 768px)': { w: '7' },
  color: 'icon.default',
  cursor: 'grab',
  // 指でつまんだときに、画面のスクロールと取り合わない
  touchAction: 'none',
  _active: { cursor: 'grabbing' },
});

export const row_select = css({
  display: 'grid',
  alignContent: 'center',
  flex: '1',
  minW: '0',
  minH: '10',
  gap: '1.5',
  px: '1',
  py: '2',
  borderRadius: 'lg-plus',
  textAlign: 'start',
  cursor: 'pointer',
  _focusVisible: { outline: 'focusRing' },
  '@container two-pane-shell (min-width: 768px)': {
    display: 'flex',
    alignItems: 'center',
    // 名前と札が1行に入らない幅では、札をまとめて次の行に送る
    flexWrap: 'wrap',
    columnGap: '2.5',
    rowGap: '1',
    px: '2',
    py: '1',
  },
});

export const row_name = css({
  display: 'flex',
  alignItems: 'center',
  minW: '0',
  gap: '2',
});

export const row_nameText = css({
  color: 'text.title',
  fontSize: 'sm-plus',
  fontWeight: 'semibold',
  overflowWrap: 'anywhere',
});

export const row_kind = css({
  flexShrink: '0',
  color: 'text.secondary',
});

export const row_labels = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '1',
  '@container two-pane-shell (min-width: 768px)': { flex: 'auto', gap: '2.5' },
});

/** 押すと設定が開くことを示す、行の右端の矢印。スマホでは札が下に並ぶので出さない */
export const row_open = css({
  flexShrink: '0',
  order: '1',
  color: 'icon.muted',
  '@container two-pane-shell (max-width: 767.98px)': { display: 'none' },
});

/** 対象の人と投稿できるかの札。広い幅では行の右端に寄せる */
export const row_access = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1',
  '@container two-pane-shell (min-width: 768px)': { order: '1', ms: 'auto' },
});

/** 設定を重ねている間はその下に隠れるので、フォーカスも止まらないようにする */
export const row_remove = css({
  '@container two-pane-shell (min-width: 768px)': {
    '[data-settings-open] &': { visibility: 'hidden' },
  },
});

export const row_issue = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  px: '0.5',
  color: 'error.text',
  fontSize: 'xs',
  fontWeight: 'semibold',
});

export const addRow = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '2',
  '@container two-pane-shell (min-width: 768px)': {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '2.5',
    ps: '7',
  },
});

export const count = css({
  gridColumn: '1 / -1',
  mt: '1.5',
  color: 'text.secondary',
  fontSize: 'xs',
  '&[data-invalid]': { color: 'error.text', fontWeight: 'semibold' },
  '@container two-pane-shell (min-width: 768px)': { ms: 'auto', mt: '0' },
});

export const preview = css({
  ...surface,
  display: 'grid',
  gap: '2.5',
  minW: '0',
  '@container two-pane-shell (min-width: 768px)': {
    gap: '3.5',
    p: '0',
    borderRadius: 'square',
    bg: 'transparent',
  },
});

export const preview_header = css({
  display: 'grid',
  gap: '2.5',
  '@container two-pane-shell (min-width: 768px)': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
});

export const preview_title = css({
  color: 'text.title',
  fontSize: 'md',
  fontWeight: 'semibold',
  '@container two-pane-shell (min-width: 768px)': { fontSize: 'sm-plus' },
});

export const preview_count = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  color: 'text.body',
  fontSize: 'xs-plus',
});

export const preview_countLabel = css({
  '@container two-pane-shell (max-width: 767.98px)': { flex: '1' },
});

export const preview_countInput = css({ w: '20' });

/** Discord のチャンネル一覧に似せた見本。スマホではカードに直接並べる */
export const preview_box = css({
  '@container two-pane-shell (min-width: 768px)': {
    px: '3.5',
    py: '3',
    borderRadius: '2xl',
    bg: 'bg.sunken',
  },
});

export const preview_category = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
  px: '1',
  pt: '1',
  pb: '1.5',
  color: 'text.body',
  fontSize: 'xs',
  fontWeight: 'bold',
});

export const preview_list = css({
  display: 'grid',
  '@container two-pane-shell (min-width: 768px)': { gap: '0.5', ps: '3' },
});

export const preview_item = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  minW: '0',
  minH: '8',
  '@container two-pane-shell (min-width: 768px)': { px: '2.5' },
});

export const preview_name = css({
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
  overflowWrap: 'anywhere',
});

export const preview_access = css({
  ms: 'auto',
  ps: '2',
  color: 'text.body',
  fontSize: 'xs',
  textAlign: 'end',
});

export const settings = cva({
  base: { display: 'grid' },
  variants: { layout: { panel: { gap: '4.5' }, sheet: { gap: '3' } } },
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

export const name_hint = css({
  display: 'flex',
  alignItems: 'baseline',
  gap: '3',
  color: 'text.secondary',
  fontSize: 'xs',
});

export const name_discord = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const name_count = css({
  flexShrink: '0',
  ms: 'auto',
  '&[data-invalid="true"]': { color: 'error.text' },
});

export const access = css({ display: 'grid', gap: '1' });

/** 見出しと選択肢の行で、列の位置をそろえる */
const accessColumns = {
  display: 'grid',
  gridTemplateColumns: '[minmax(0, 1fr) repeat(3, 3.25rem)]',
  alignItems: 'center',
  columnGap: '1',
} as const;

export const access_header = css({
  ...accessColumns,
  color: 'text.secondary',
  fontSize: 'xs',
  textAlign: 'center',
});

export const access_row = css({
  ...accessColumns,
  minH: '12',
  borderRadius: 'lg',
  cursor: 'pointer',
  '&:has(input:focus-visible)': { outline: 'focusRing' },
});

export const access_name = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const access_mark = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '5',
  h: '5',
  borderRadius: 'full',
  borderWidth: 'thin',
  borderStyle: 'solid',
  borderColor: 'text.placeholder',
  color: 'transparent',
  _checked: {
    bg: 'primary.default',
    borderColor: 'primary.default',
    color: 'text.white',
  },
});

export const access_ability = cva({
  base: {
    display: 'grid',
    justifyItems: 'center',
    gap: '0.5',
    fontSize: 'xs',
    whiteSpace: 'nowrap',
  },
  variants: {
    ability: {
      write: { color: 'text.body' },
      read: { color: 'text.body' },
      hidden: { color: 'text.secondary' },
    },
  },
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

export const dialogBody = css({ display: 'grid', gap: '4' });

export const copyField_input = css({ textOverflow: 'ellipsis' });

/** 欄の内側の余白に重ね、右端のすき間を上下とそろえる */
export const copyField_button = css({ me: '-2' });

export const share_notice = css({ justifySelf: 'start' });

export const stopSharing_id = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  px: '3.5',
  py: '3',
  borderRadius: '2xl',
  bg: 'bg.subtle',
});

export const stopSharing_value = css({
  flex: '1',
  minW: '0',
  color: 'text.secondary',
  textDecoration: 'line-through',
});

/** フッターの左端に置く */
export const import_limit = css({
  display: 'flex',
  alignItems: 'center',
  me: 'auto',
});

export const shared_header = css({ display: 'grid', gap: '1' });

export const shared_name = css({
  color: 'text.title',
  fontSize: 'lg',
  fontWeight: 'bold',
  overflowWrap: 'anywhere',
  borderRadius: 'sm',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const shared_channels = css({
  display: 'grid',
  gap: '0.5',
  p: '1.5',
  borderRadius: '2xl',
  bg: 'bg.subtle',
});

export const shared_channel = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
  px: '2.5',
  py: '2',
});

export const shared_labels = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1',
  ms: 'auto',
});
