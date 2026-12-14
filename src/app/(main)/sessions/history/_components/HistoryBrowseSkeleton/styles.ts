import { css } from '@/styled-system/css';

export const historyBrowseSkeleton_layout = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  gap: '5',
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
  },
});

export const historyBrowseSkeleton_sideColumn = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': {
    display: 'flex',
    flexDirection: 'column',
    maxH: 'desktopContentHeight',
  },
});

export const historyBrowseSkeleton_stack = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
  minW: '0',
});

export const historyBrowseSkeleton_navigation = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});
