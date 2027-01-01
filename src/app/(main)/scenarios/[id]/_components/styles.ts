import { css, cx } from '@/styled-system/css';

// 関連セッション・プレイ動画
export const section = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
  minW: '0',
});

export const section_title = css({
  m: '0',
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const section_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  columnGap: '3.5',
  rowGap: '2',
});

const sectionEmptyRaw = css.raw({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3.5',
  py: '7',
  textAlign: 'center',
  color: 'text.secondary',
  fontSize: 'xs',
});

export const section_empty = css(sectionEmptyRaw);

export const section_loadError = css(sectionEmptyRaw, { color: 'error.text' });

export const section_emptyText = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1',
});

export const relatedList = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
  listStyle: 'none',
  m: '0',
  p: '0',
});

export const relatedCard = css({
  flexDirection: 'row',
  alignItems: 'center',
  gap: '4',
  minW: '0',
});

export const sessionRow = css({
  color: 'text.title',
  textDecoration: 'none',
});

export const sessionRow_info = css({
  display: 'flex',
  flexDirection: 'column',
  flex: '1',
  gap: '1',
  minW: '0',
  overflowWrap: 'anywhere',
});

export const sessionRow_name = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const sessionRow_meta = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const sessionRow_caret = css({
  w: '4.5',
  h: '4.5',
  flexShrink: '0',
  color: 'text.secondary',
});

// 動画の投稿者ページへのリンク
export const userLink = css({
  color: 'current',
  textDecoration: 'none',
  transitionProperty: '[color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _hover: { color: 'text.body' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

// ========================================
// 動画行
// ========================================
export const videoSection_title = cx(section_title, css({ mr: 'auto' }));

// スマホでは、見出しと登録のボタンの下の行に置く
export const videoSection_spoilerSwitch = css({
  display: 'flex',
  justifyContent: 'flex-end',
  order: { base: '1', md: '0' },
  width: { base: 'full', md: 'auto' },
});

export const videoForm = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4.5',
});

export const videoForm_spoiler = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '3.5',
});

export const videoForm_spoilerLabel = css({
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
  cursor: 'pointer',
});

// サムネイル全面のリンク（ネタバレ解除後のみ表示）
export const videoRow_thumbnailLink = css({
  position: 'relative',
  display: 'block',
  width: 'full',
  height: 'full',
});

// スクリーンリーダー専用テキスト
export const srOnly = css({
  srOnly: true,
});

export const videoRow_thumbnail = css({
  position: 'relative',
  width: '25',
  aspectRatio: 'wide',
  borderRadius: 'lg',
  overflow: 'hidden',
  bg: 'bg.subtle',
  flexShrink: '0',
  _focusVisibleWithin: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const videoRow_playIcon = css({
  position: 'absolute',
  top: '[50%]',
  left: '[50%]',
  transform: 'translate(-50%, -50%)',
  color: 'overlay.light',
});

export const videoRow_spoilerOverlay = css({
  position: 'absolute',
  inset: '0',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '1',
  bg: 'overlay.dark',
  backdropFilter: '[blur(8px)]',
  color: 'text.white',
  fontSize: '2xs',
  cursor: 'pointer',
  transitionProperty: '[opacity]',
  transitionDuration: 'fast',
  border: 'none',
  width: 'full',
  height: 'full',
  _hover: {
    opacity: 'hover',
  },
});

export const videoRow_placeholder = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 'full',
  height: 'full',
  bg: 'neutral.solid',
  color: 'overlay.light',
});

export const videoRow_info = css({
  flex: '1',
  minWidth: '0',
});

export const videoRow_title = css({
  // 当たり判定を文字列幅に一致させる（blockだと行幅いっぱいになる）
  display: 'inline-block',
  maxWidth: 'full',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
  lineHeight: 'snug',
  overflowWrap: 'anywhere',
  textDecoration: 'none',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

// 削除したあとにフォーカスを受ける
export const videoRow = cx(
  relatedCard,
  css({ _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' } }),
);

export const videoRow_meta = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: '3.5',
  rowGap: '1',
  mt: '1',
  color: 'text.secondary',
  fontSize: 'xs',
  overflowWrap: 'anywhere',
});

// 文字の大きさのままだと指で押しにくいので、見た目を変えずに押せる範囲を広げる
export const videoRow_delete = css({
  p: '2',
  m: '-2',
  color: 'text.secondary',
  fontSize: 'xs',
  cursor: 'pointer',
  _hover: { color: 'text.body' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  '&[aria-disabled=true]': { cursor: 'default', opacity: 'disabled' },
});

export const video_thumbnailImage = css({
  objectFit: 'cover',
});

// ========================================
// レビューセクション
// ========================================
export const reviewSection = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
  minW: '0',
});

export const reviewSection_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  columnGap: '3.5',
  rowGap: '2',
});

export const reviewSection_heading = css({
  display: 'flex',
  flexWrap: 'wrap',
  flexBasis: 'full',
  alignItems: 'center',
  gap: '2.5',
});

export const reviewSection_title = css({
  m: '0',
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const reviewSection_note = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const reviewSection_write = css({
  ml: 'auto',
});

export const reviewSection_controls = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexBasis: 'full',
  columnGap: '3.5',
  rowGap: '2',
  // ラベル内では折り返さず、コントロール単位で折り返す
  whiteSpace: 'nowrap',
});

export const reviewSection_sort = css({
  w: '32',
});

export const reviewSection_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
});

export const reviewSection_errorText = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1',
  fontSize: 'sm',
  color: 'text.error',
});

// ========================================
// もっと見るボタン
// ========================================
export const loadMore = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3',
  mt: '5',
});

// ========================================
// 動画の登録と削除のダイアログ
// ========================================
export const deleteVideo_title = css({
  display: 'block',
  mb: '1.5',
  fontWeight: 'semibold',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const videoForm_titleCount = css({
  alignSelf: 'flex-end',
  color: 'text.secondary',
  fontSize: 'xs',
  '&[data-invalid="true"]': { color: 'error.text' },
});
