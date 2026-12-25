import { css } from '@/styled-system/css';

export const sidebar = css({
  display: 'grid',
  gap: '3',
});

export const memberList = css({
  display: 'grid',
  gap: '2.5',
  listStyleType: 'disc',
});

export const withdrawn = css({
  display: 'grid',
  gap: '2.5',
});

export const withdrawn_heading = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const chips = css({
  border: 'none',
  m: '0',
  p: '0',
  minW: '0',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
});

export const timeChip = css({
  fontVariantNumeric: 'tabular-nums',
});

export const message = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

export const error = css({
  fontSize: 'sm',
  color: 'text.error',
});
