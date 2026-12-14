import { css } from '@/styled-system/css';

export const mobileOnly = css({
  display: 'block',
  md: {
    display: 'none',
  },
});

export const stickyBar = css({
  position: 'sticky',
  bottom: { base: '[var(--mobile-bottom-nav-offset, 0px)]', md: '0' },
  transitionProperty: '[bottom]',
  transitionDuration: 'normal',
  transitionTimingFunction: 'ease-out',
  zIndex: 'sticky',
  width: 'full',
  mt: 'auto',
  py: '2',
});

export const stickyBarInner = css({
  width: 'full',
  borderRadius: '2xl',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  bg: 'bg.card',
  boxShadow: 'card.default',
  p: '3',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '3',
});

export const stickySummary = css({
  minW: '0',
  flexGrow: '1',
  // biome-ignore lint/plugin: デスクトップでは内容に応じた flex-basis: auto が必要で、Panda の型に auto がない
  flexBasis: { base: 'full', md: '[auto]' },
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  columnGap: '3',
  rowGap: '1',
});

export const stickyActions = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  alignItems: 'center',
  flexGrow: '1',
  gap: '2',
});

export const stickyStatus = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.body',
  overflowWrap: 'anywhere',
  '&:empty': { position: 'absolute' },
});

export const stickyError = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '2',
  px: '2',
  py: '1',
  rounded: 'md',
  bg: 'bg.error',
  color: 'error.text',
  fontSize: 'xs',
  fontWeight: 'semibold',
  overflowWrap: 'anywhere',
  '& svg': { flexShrink: '0', fontSize: 'md' },
});
