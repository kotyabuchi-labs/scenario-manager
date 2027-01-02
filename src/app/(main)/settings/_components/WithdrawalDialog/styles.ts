import { css } from '@/styled-system/css';

// 警告の面
export const warning = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '2.5',
  px: '3.5',
  py: '3',
  borderRadius: '2xl',
  bg: 'bg.error',
});

export const warning_icon = css({
  flexShrink: '0',
  mt: '0.5',
  color: 'error.text',
});

export const warning_title = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  lineHeight: 'relaxed',
  color: 'error.text',
});

export const cancelled = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '1.5',
  flex: '1',
  minW: '0',
});

export const cancelled_hint = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
});

// 行の地は警告の面の端まで広げ、日付を見出しの文字にそろえる
export const cancelled_list = css({
  alignSelf: 'stretch',
  ml: '-3',
  mr: '-2',
});

export const cancelled_link = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  p: '3',
  borderRadius: '2xl',
  color: 'text.title',
  textDecoration: 'none',
  _hover: { bg: 'bg.card' },
  _focusVisible: { outline: 'focusRing' },
});

export const cancelled_caret = css({
  flexShrink: '0',
  color: 'text.secondary',
});

export const session_info = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '1',
  flex: '1',
  minW: '0',
});

export const session_name = css({
  maxW: 'full',
  truncate: true,
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const session_meta = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '1.5',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const effects = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  minW: '0',
});

export const effects_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  fontSize: 'sm',
  lineHeight: 'relaxed',
});

// 項目の途中では折り返さない
export const effects_items = css({
  mt: '1',
  wordBreak: 'keep-all',
});

export const leaving = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const leaving_title = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const leaving_row = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  py: '2',
});

export const field = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const field_label = css({
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const loadError = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3.5',
  py: '3',
  fontSize: 'sm',
});

export const loadError_icon = css({ color: 'error.text' });

export const skeleton = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});
