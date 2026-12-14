import { css } from '@/styled-system/css';

export const card = css({
  display: 'grid',
  gap: '4',
  p: {
    base: '4',
    sm: '5.5',
  },
  color: 'text.body',
});

export const card_heading = css({
  display: 'grid',
  gap: '1',
});

export const card_title = css({
  color: 'text.title',
  fontSize: 'lg',
  fontWeight: 'semibold',
  lineHeight: 'snug',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const card_hint = css({
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'normal',
});

export const card_form = css({
  display: 'grid',
  gap: '4',
});

export const card_message = css({
  display: 'grid',
  gap: '2',
});

export const card_label = css({
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const card_error = css({
  p: '3',
  borderRadius: 'lg',
  bg: 'error.subtle',
  color: 'error.text',
  fontSize: 'sm',
});

export const pending_status = css({
  display: 'grid',
  gap: '3.5',
});

export const pending_heading = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
});

export const pending_icon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '10',
  h: '10',
  borderRadius: 'xl-plus',
  bg: 'info.subtle',
  color: 'info.text',
});

export const pending_description = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
});

export const pending_cancel = css({
  justifySelf: 'start',
});
