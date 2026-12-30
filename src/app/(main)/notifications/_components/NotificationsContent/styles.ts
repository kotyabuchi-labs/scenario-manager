import { css } from '@/styled-system/css';

export const main_body = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '6',
});

export const main_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '3.5',
});

export const main_heading = css({
  display: 'flex',
  flexGrow: '1',
  alignItems: 'baseline',
  gap: '2',
});

export const main_title = css({
  color: 'text.title',
  fontSize: '2xl-plus',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const main_unread = css({
  color: 'text.secondary',
  fontSize: 'md',
  fontWeight: 'medium',
});

export const main_note = css({
  color: 'text.secondary',
  fontSize: 'xs-plus',
});
