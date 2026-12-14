import { css } from '@/styled-system/css';

export const historyList_panel = css({ minW: '0' });

export const historyList_srOnly = css({ srOnly: true });

export const historyList_content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
  minW: '0',
});

export const historyList_notice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2.5',
  py: '5',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const historyList_empty = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2',
  p: '8',
  bg: 'bg.card',
  borderRadius: '3xl',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const historyList_emptyTitle = css({
  color: 'text.title',
  fontSize: 'md',
  fontWeight: 'semibold',
});
