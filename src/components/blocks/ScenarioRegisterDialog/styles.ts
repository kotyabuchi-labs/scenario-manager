import { css } from '@/styled-system/css';

export const nav = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const navItem = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3.5',
  minH: '16',
  px: '4.5',
  borderRadius: '2xl-plus',
  bg: 'bg.subtle',
  color: 'text.title',
  fontSize: 'sm-plus',
  fontWeight: 'semibold',
  textDecoration: 'none',
  transitionProperty: 'colors',
  transitionDuration: 'fast',
  '& > span': {
    flex: '1',
  },
  _hover: {
    bg: 'bg.muted',
    '& > span': {
      textDecoration: 'underline',
      textDecorationColor: 'border.underline',
    },
  },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const navIcon = css({
  flexShrink: '0',
  color: 'text.body',
});

export const navArrow = css({
  flexShrink: '0',
  color: 'text.secondary',
});
