import { css } from '@/styled-system/css';

export const browse_layout = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  gap: '5',
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
  },
});

export const browse_sideColumn = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': {
    display: 'flex',
    flexDirection: 'column',
    maxH: 'desktopContentHeight',
  },
});

export const browse_narrowOnly = css({
  flexShrink: '0',
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});
