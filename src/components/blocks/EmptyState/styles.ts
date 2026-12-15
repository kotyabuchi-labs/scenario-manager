import { css } from '@/styled-system/css';

export const emptyState = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  flex: '1',
  minH: { base: '60', md: '100' },
  gap: '3',
  py: '6',
  textAlign: 'center',
});

export const emptyState_icon = css({
  display: 'flex',
  fontSize: '5xl',
  color: 'icon.muted',
});

export const emptyState_title = css({
  fontSize: 'md',
  color: 'text.body',
});

export const emptyState_subtitle = css({
  fontSize: 'sm',
  color: 'text.secondary',
});
