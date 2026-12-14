import { css } from '@/styled-system/css';

export const main_body = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '6',
});

export const main_header = css({
  display: 'flex',
  alignItems: 'baseline',
  gap: '2',
});

export const main_title = css({
  color: 'text.title',
  fontSize: '2xl-plus',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
});

export const main_unread = css({
  color: 'text.secondary',
  fontSize: 'md',
  fontWeight: 'medium',
});
