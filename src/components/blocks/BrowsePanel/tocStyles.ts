import { css } from '@/styled-system/css';

export const tocTitle = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
  mb: '1.5',
  px: '3',
});

export const mobileToc = css({
  position: 'sticky',
  top: '8',
  zIndex: 'sticky',
  display: 'flex',
  justifyContent: 'flex-end',
});

export const drawerBackdrop = css({
  position: 'fixed',
  inset: '0',
  bg: 'overlay.dark',
  zIndex: 'overlay',
  _open: {
    animation: '[fadeIn var(--durations-normal) var(--easings-standard-out)]',
  },
  _closed: {
    animation: '[fadeOut var(--durations-normal) var(--easings-standard-in)]',
  },
});

export const drawerPositioner = css({
  position: 'fixed',
  inset: '0',
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  zIndex: 'modal',
});

export const drawerContent = css({
  outline: 'none',
  width: 'full',
  maxH: '[85dvh]',
  overflowY: 'auto',
  bg: 'bg.card',
  borderTopLeftRadius: 'xl-plus',
  borderTopRightRadius: 'xl-plus',
  p: '4.5',
  shadow: 'dialog.default',
  _open: {
    animation:
      '[slideInUp var(--durations-normal) var(--easings-standard-out)]',
  },
  _closed: {
    animation:
      '[slideOutDown var(--durations-normal) var(--easings-standard-in)]',
  },
});

export const drawerHeader = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2.5',
  mb: '3.5',
});
