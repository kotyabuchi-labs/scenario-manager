import { css } from '@/styled-system/css';

export const rows = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  listStyle: 'none',
});

export const notice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '3',
  py: '3',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const votes = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  minW: '10',
  h: '12',
  px: '1',
  borderRadius: 'xl',
  bg: 'bg.tint',
  fontSize: 'sm',
  fontVariantNumeric: 'tabular-nums',
  lineHeight: 'tight',
});

export const srOnly = css({ srOnly: true });
