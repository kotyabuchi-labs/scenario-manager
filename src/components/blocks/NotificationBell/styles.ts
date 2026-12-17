import { css } from '@/styled-system/css';

export const bell = css({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: '11',
  h: '11',
  rounded: 'full',
  bg: 'bg.card',
  color: 'text.body',
  shadow: 'card.default',
  cursor: 'pointer',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  _hover: { shadow: 'card.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const bell_badge = css({
  position: 'absolute',
  top: '-1',
  right: '-1',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minW: '5',
  h: '5',
  px: '1.5',
  rounded: 'full',
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
  fontSize: 'xs-minus',
  fontWeight: 'bold',
  lineHeight: 'none',
});

// ベルのパネル（モックの幅400・角丸24・影は浮かせる面）
export const panel = css({
  zIndex: 'dropdown',
  w: '100',
  p: '2',
  rounded: '3xl',
  bg: 'bg.raised',
  shadow: 'menu.default',
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  outline: 'none',
  _open: {
    animation: '[fadeIn var(--durations-normal) var(--easings-standard-out)]',
  },
  _closed: {
    animation: '[fadeOut var(--durations-fast) var(--easings-standard-in)]',
  },
});

export const panel_header = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  pt: '2',
  pr: '2',
  pb: '1.5',
  pl: '3',
});

export const panel_title = css({
  flex: '1',
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const panel_unreadCount = css({
  fontSize: 'xs-plus',
  fontWeight: 'medium',
  color: 'text.secondary',
});

export const panel_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
});

export const panel_empty = css({
  px: '3',
  py: '6',
  textAlign: 'center',
  fontSize: 'xs-plus',
  color: 'text.secondary',
});

export const panel_showAll = css({
  h: '10',
  rounded: 'xl',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '1.5',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
  textDecoration: 'none',
  _hover: { bg: 'bg.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});
