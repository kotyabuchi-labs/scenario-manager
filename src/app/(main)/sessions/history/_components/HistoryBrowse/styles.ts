import { css } from '@/styled-system/css';

export const browse_narrowOnly = css({
  flexShrink: '0',
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});
