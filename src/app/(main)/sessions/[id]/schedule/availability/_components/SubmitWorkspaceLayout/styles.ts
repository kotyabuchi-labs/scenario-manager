import { css } from '@/styled-system/css';

export const workspacePanels = css({
  display: 'grid',
  alignItems: 'start',
  gap: '4',
  '@container (min-width: 640px)': {
    gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)',
  },
});
