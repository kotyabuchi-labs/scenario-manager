import { css } from '@/styled-system/css';

/** 設定の画面（プロフィール設定・アプリ設定・チャンネル構成）で共通の骨組み */
export const settings_shell = css({
  containerType: 'inline-size',
  containerName: 'two-pane-shell',
  minWidth: '0',
});

export const settings_grid = css({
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

export const settings_unregisteredTitle = css({ srOnly: true });

/** 右の面。中の BrowsePanel を高さいっぱいに広げる */
export const settings_editor = css({
  display: 'flex',
  minH: '0',
  minW: '0',
  '& > [data-browse-panel]': { flex: '1' },
});

export const settings_title = css({
  color: 'text.title',
  fontSize: '2xl',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
});

export const settings_sections = css({
  display: 'grid',
  gap: '5',
  maxW: 'contentWidth.wide',
  mx: 'auto',
});

export const settings_section = css({
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: '3xl-plus',
  boxShadow: 'card.default',
  minW: '0',
  display: 'grid',
  gap: '4',
  p: { base: '4', md: '6' },
  scrollMarginTop: '4',
});

export const settings_sectionTitle = css({
  color: 'text.title',
  fontSize: 'xl',
  fontWeight: 'semibold',
});
