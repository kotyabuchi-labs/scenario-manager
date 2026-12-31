import { css } from '@/styled-system/css';

export const workspace = css({
  display: 'grid',
  gap: '4',
  md: {
    gridTemplateColumns: 'minmax(0, 1fr) 360px',
    gap: '6',
  },
});

export const workspaceMain = css({
  display: 'flex',
  flexDirection: 'column',
  minW: '0',
  containerType: 'inline-size',
  gap: '5.5',
  pt: { base: '4', md: '7' },
  px: { base: '4', md: '8' },
  pb: '4',
  // スマホでは外枠の地が面と同じ色なので、面で囲まない
  md: { bg: 'bg.panel', borderRadius: '3xl-plus' },
});

export const workspaceHeading = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'start',
  gap: '2',
});

export const workspaceHeadingIcon = css({ fontSize: 'lg' });

export const workspaceTitleRow = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  rowGap: '1.5',
  columnGap: '3.5',
  width: 'full',
  '& > *': { maxWidth: 'full' },
});

export const workspaceTitle = css({
  color: 'text.title',
  fontSize: '2xl-plus',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
});

export const workspaceDescription = css({
  color: 'text.secondary',
  fontSize: 'sm',
  overflowWrap: 'anywhere',
});

export const desktopSidebar = css({
  display: 'none',
  alignSelf: 'start',
  md: {
    display: 'block',
  },
});

export const mobileDrawerBackdrop = css({
  position: 'fixed',
  inset: '0',
  bg: 'overlay.dark',
  zIndex: 'overlay',
  md: {
    display: 'none',
  },
  _open: {
    animation: '[fadeIn var(--durations-normal) var(--easings-standard-out)]',
  },
  _closed: {
    animation: '[fadeOut var(--durations-normal) var(--easings-standard-in)]',
  },
});

export const mobileDrawerPositioner = css({
  position: 'fixed',
  inset: '0',
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  zIndex: 'modal',
  md: {
    display: 'none',
  },
});

export const mobileDrawerContent = css({
  outline: 'none',
  width: 'full',
  maxH: '[85dvh]',
  bg: 'bg.cardHover',
  borderTopLeftRadius: '3xl',
  borderTopRightRadius: '3xl',
  boxShadow: 'dialog.default',
  display: 'grid',
  gridTemplateRows: 'auto auto minmax(0,1fr)',
  _open: {
    animation:
      '[slideInUp var(--durations-normal) var(--easings-standard-out)]',
  },
  _closed: {
    animation:
      '[slideOutDown var(--durations-normal) var(--easings-standard-in)]',
  },
});

export const mobileDrawerHandle = css({
  display: 'flex',
  justifyContent: 'center',
  py: '2',
});

export const mobileDrawerHandleBar = css({
  width: '10',
  height: '1',
  rounded: 'full',
  bg: 'border.default',
});

export const mobileDrawerHeader = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '3',
  px: '4',
  py: '3',
  borderBottom: 'soft',
  '& > :last-child': { marginInlineStart: 'auto' },
});

export const mobileDrawerBody = css({
  minH: '0',
  overflowY: 'auto',
  p: '4',
  // 面のスクロールバー用の余白を保ち、ドロワー本体でスクロールする。
  '--scroll-area-overflow-y': 'hidden',
});

export const mobileDrawerTitleHidden = css({ srOnly: true });

export const mobileDrawerTitle = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
});
