import { css } from '@/styled-system/css';

export const userDetailShell = css({
  containerType: 'inline-size',
  containerName: 'two-pane-shell',
  minWidth: '0',
});

export const userDetailGrid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '6',
  width: 'full',
  minWidth: '0',
  p: '6',
  lg: { p: '0' },
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
    gap: '5',
    height: 'desktopContentHeight',
  },
});

export const detailViewport = css({
  minWidth: '0',
  '@container two-pane-shell (min-width: 1072px)': {
    minHeight: '0',
    overflowY: 'auto',
    // パネルは中身の高さまで伸ばしてこの枠でスクロールさせる。中身が短いときは枠の高さまで広げる。
    // （grid にすると、minHeight 0 のパネルが行の高さ＝枠の高さで止まり、下が切れてスクロールできない）
    '& > *': { minHeight: 'full' },
  },
});
