import { css, cva } from '@/styled-system/css';

export const header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: 'full',
  height: '14',
  px: '4',
  bg: 'bg.card',
  boxShadow: 'header.default',
  md: {
    height: '16',
    px: '8',
  },
  lg: {
    display: 'none',
  },
});

export const logo = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  minW: '0',
  cursor: 'pointer',
  textDecoration: 'none',
});

export const logoIconFrame = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '8',
  height: '8',
  borderRadius: 'md',
  bg: 'primary.subtle',
  flexShrink: '0',
});

export const logoIcon = css({
  color: 'primary.text',
});

export const logoText = css({
  fontSize: { base: 'md', md: 'lg' },
  fontWeight: 'bold',
  color: 'primary.text',
  truncate: true,
});

export const navLinks = css({
  display: 'none',
  alignItems: 'center',
  gap: '4',
  md: {
    display: 'flex',
  },
});

export const navLink = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '1',
    minH: '11',
    justifyContent: 'center',
    cursor: 'pointer',
    textDecoration: 'none',
    transitionProperty: 'common',
    transitionDuration: 'normal',
    _hover: {
      opacity: 'hover',
    },
  },
  variants: {
    active: {
      true: {},
      false: {},
    },
  },
});

export const navLinkText = cva({
  base: {
    fontSize: 'sm',
  },
  variants: {
    active: {
      true: {
        fontWeight: 'semibold',
        color: 'primary.text',
      },
      false: {
        fontWeight: 'medium',
        color: 'text.secondary',
      },
    },
  },
});

export const navLinkLine = cva({
  base: {
    width: 'full',
    height: '0.5',
    borderRadius: 'full',
    transitionProperty: 'common',
    transitionDuration: 'normal',
  },
  variants: {
    active: {
      true: {
        bg: 'primary.default',
      },
      false: {
        bg: 'transparent',
      },
    },
  },
});

export const userArea = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  flexShrink: '0',
});

export const avatarTrigger = css({
  display: 'flex',
  borderRadius: 'full',
  cursor: 'pointer',
  _focusVisible: {
    outline: 'focusRing',
    outlineOffset: '0.5',
  },
});

export const registerButton = css({
  display: { base: 'none', md: 'inline-flex' },
});
