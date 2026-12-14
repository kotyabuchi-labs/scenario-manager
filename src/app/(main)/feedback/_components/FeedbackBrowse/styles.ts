import { css } from '@/styled-system/css';

export const layout = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  gap: '5',
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
  },
});

export const filterColumn = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': {
    display: 'flex',
    flexDirection: 'column',
    maxH: 'desktopContentHeight',
  },
});

export const narrowOnly = css({
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const controls = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  flexWrap: 'wrap',
  gap: '2',
});

export const sort = css({
  fontSize: 'xs',
  whiteSpace: 'nowrap',
});

export const count = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.secondary',
  whiteSpace: 'nowrap',
});

export const cards = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '3',
});

export const status = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

export const notice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2',
  py: '5',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const emptyTitle = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});
