import { css } from '@/styled-system/css';

/** @internal Story だけで使う */
export const compactList_preview = css({ w: 'sidePanelWidth', maxW: 'full' });

export const srOnly = css({ srOnly: true });

export const compactList_groups = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const compactGroup_section = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const compactGroup_heading = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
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
