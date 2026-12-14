import { css } from '@/styled-system/css';

export const list_container = css({
  minW: '0',
  containerType: 'inline-size',
});

export const list_grid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '4',
  // カードが横一列に収まる幅（約400px）を保てるときだけ2列にする
  '@container (min-width: 880px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
});
