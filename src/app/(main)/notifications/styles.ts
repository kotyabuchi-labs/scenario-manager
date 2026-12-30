import { css } from '@/styled-system/css';

export const notificationsShell = css({
  containerType: 'inline-size',
  containerName: 'two-pane-shell',
  minWidth: '0',
});

// 左の列（通知の種類）と本体。プロフィール設定と同じ2列の外枠
export const notificationsGrid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '6',
  width: 'full',
  minWidth: '0',
  // 一覧と詳細の外枠（TwoPaneShell）を使わない画面なので、アプリ外枠に余白がない lg 未満だけ、面の周りに余白を取る。
  p: '6',
  lg: { p: '0' },
  // 左の列は2列に並ぶ幅だけで出す。それより狭い幅では、種類を一覧の上のチェックボックスで選ぶ
  '& > [data-browse-panel=filter]': { display: 'none' },
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
    gap: '5',
    height: 'desktopContentHeight',
    '& > [data-browse-panel=filter]': { display: 'flex' },
  },
});

// 読み込み中の行（NotificationRow と同じ余白と並び）
export const loading_row = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '3.5',
  px: '4',
  py: '3.5',
});

export const loading_rowBody = css({
  flex: '1',
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});
