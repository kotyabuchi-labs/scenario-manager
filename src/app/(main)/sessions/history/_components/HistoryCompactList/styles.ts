import { css } from '@/styled-system/css';

export const compactList_groups = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const compactList_month = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const compactList_monthHeading = css({
  px: '2',
  py: '1',
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const compactList_rows = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  listStyle: 'none',
});

export const compactList_notice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '3',
  p: '3',
  fontSize: 'sm',
  color: 'text.secondary',
});

/** @internal Story だけで使う */
export const compactList_preview = css({ w: 'sidePanelWidth', maxW: 'full' });

export const srOnly = css({ srOnly: true });
