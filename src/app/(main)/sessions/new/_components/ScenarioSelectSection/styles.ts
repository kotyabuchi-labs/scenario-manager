import { css } from '@/styled-system/css';

export const scenarioSectionEmpty = css({
  display: 'flex',
  justifyContent: 'center',
  p: '4',
  bg: 'bg.sunken',
  rounded: '2xl-plus',
  borderWidth: 'thin',
  borderStyle: 'dashed',
  borderColor: 'border.subtle',
});

export const scenarioCard = css({
  display: 'grid',
  gridTemplateColumns: {
    base: 'auto minmax(0, 1fr)',
    sm: 'auto minmax(0, 1fr) auto',
  },
  alignItems: 'center',
  gap: { base: '2', sm: '4' },
  p: '3',
  bg: 'bg.sunken',
  rounded: '2xl-plus',
});

export const scenarioCard_thumbnail = css({
  position: 'relative',
  display: 'grid',
  placeItems: 'center',
  w: '16',
  aspectRatio: 'square',
  rounded: '2xl',
  overflow: 'hidden',
  bg: 'bg.muted',
  color: 'text.secondary',
  fontSize: 'xl',
  borderWidth: 'thin',
  borderStyle: 'solid',
  borderColor: 'bg.card',
});

export const scenarioCard_image = css({
  objectFit: 'cover',
});

export const scenarioCard_content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  minW: '0',
});

export const scenarioCard_system = css({
  fontSize: 'xs',
  color: 'text.secondary',
  overflowWrap: 'anywhere',
});

export const scenarioCard_title = css({
  fontSize: 'md',
  fontWeight: 'bold',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const scenarioCard_meta = css({
  fontSize: 'supporting',
  color: 'text.body',
});

export const scenarioCard_actions = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: '1',
  gridColumn: { base: '1 / -1', sm: 'auto' },
});

// シナリオ検索モーダル
export const modalBody = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4.5',
  flex: '1',
  minH: '0',
});

export const searchPanel = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  flexShrink: '0',
});

// スマホの幅では1欄ずつ縦に並べる（入力欄の文字は16px で、横に2つ並べるとプレースホルダーが切れる）
export const searchFields = css({
  display: 'flex',
  flexDirection: { base: 'column', sm: 'row' },
  gap: '2.5',
});

export const searchField = css({
  flex: '1',
  minW: '0',
});

export const searchLabel = css({
  display: 'block',
  mb: '1.5',
  fontSize: 'xs-plus',
  fontWeight: 'semibold',
  color: 'text.body',
});

// 文字の大きさは入力欄のレシピに任せる（タッチ操作の端末は 16px。小さくすると iPhone の Safari がフォーカス時に拡大する）
export const searchInput = css({
  '&::-webkit-search-cancel-button': {
    display: 'none',
  },
});

export const clearButton = css({
  display: 'inline-grid',
  placeItems: 'center',
  w: { base: '6', sm: 'control.xs' },
  h: { base: '6', sm: 'control.xs' },
  me: '-2',
  rounded: 'lg-plus',
  color: 'text.secondary',
  cursor: 'pointer',
  _hover: {
    bg: 'bg.muted',
    color: 'text.title',
  },
  _focusVisible: {
    outline: 'focusRing',
  },
  _disabled: {
    opacity: 'disabled',
    cursor: 'not-allowed',
  },
});

export const filterRow = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2.5',
});

export const systemSelect = css({
  maxW: 'full',
  flexShrink: '0',
});

export const filterLabel = css({
  fontSize: 'xs-plus',
  fontWeight: 'semibold',
  color: 'text.body',
  whiteSpace: 'nowrap',
});

export const filterChips = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
});

export const filterChip = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  px: { base: '2', sm: '3' },
  h: 'control.xs',
  borderRadius: 'full',
  fontSize: { base: 'xs', sm: 'xs-plus' },
  fontWeight: 'semibold',
  whiteSpace: 'nowrap',
  bg: 'bg.sunken',
  color: 'text.body',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  cursor: 'pointer',
  _hover: {
    bg: 'bg.subtle',
  },
  _focusVisible: {
    outline: 'focusRing',
  },
  '&[aria-pressed="true"]': {
    bg: 'primary.subtle',
    color: 'primary.text',
    borderColor: 'primary.default',
  },
});

export const scenarioList_heading = css({
  fontSize: 'xs-plus',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const scenarioList = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
  flex: '1',
  minH: '0',
  overflowY: 'auto',
  // フォーカスリングをスクロール領域の端で切らない。
  p: '1',
  m: '-1',
});

export const scenarioList_empty = css({
  textAlign: 'center',
  color: 'text.secondary',
  px: '6',
  py: '8',
  fontSize: 'md',
});

export const scenarioList_item = css({
  display: 'flex',
  alignItems: 'center',
  flexShrink: '0',
  gap: '3.5',
  p: '2',
  pe: '3',
  w: 'full',
  rounded: '2xl-plus',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  bg: 'bg.sunken',
  textAlign: 'left',
  cursor: 'pointer',
  _hover: {
    bg: 'bg.subtle',
  },
  _focusVisible: {
    outline: 'focusRing',
  },
  '&[aria-checked="true"]': {
    bg: 'bg.success',
    borderColor: 'primary.default',
  },
});

export const scenarioList_itemSwatch = css({
  flexShrink: '0',
  w: '14',
  h: '14',
  rounded: 'xl-plus',
  borderWidth: 'thin',
  borderStyle: 'solid',
  borderColor: 'bg.card',
});

export const scenarioList_itemContent = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  flex: '1',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const scenarioList_itemSystem = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const scenarioList_itemName = css({
  fontSize: 'sm-plus',
  fontWeight: 'bold',
  color: 'text.title',
});

export const scenarioList_itemMeta = css({
  fontSize: 'xs-plus',
  color: 'text.body',
});

export const scenarioList_itemCheck = css({
  flexShrink: '0',
  color: 'primary.default',
});

/** 選んだシナリオの読み上げ用（画面には出さない） */
export const scenarioList_selection = css({ srOnly: true });
