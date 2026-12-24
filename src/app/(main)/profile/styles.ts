import { css } from '@/styled-system/css';

export const profileShell = css({
  containerType: 'inline-size',
  containerName: 'two-pane-shell',
  minWidth: '0',
});

export const profileGrid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '6',
  width: 'full',
  minWidth: '0',
  // 一覧と詳細の外枠（TwoPaneShell）を使わない画面なので、一覧単独表示と同じく
  // アプリ外枠に余白がない lg 未満だけ、面の周りに余白を取る。
  p: '6',
  lg: { p: '0' },
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
    gap: '5',
    height: 'desktopContentHeight',
  },
});

export const unregisteredTitle = css({ srOnly: true });
