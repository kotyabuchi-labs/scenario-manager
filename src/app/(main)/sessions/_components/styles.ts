import { css, cva } from '@/styled-system/css';

export const tabBar = css({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  minW: '0',
});

export const tabContainer = css({
  display: 'flex',
  maxW: 'full',
  bg: 'bg.raised',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: 'md',
  p: '1',
  shadow: 'input.default',
});

export const tabButton = cva({
  base: {
    border: 'none',
    borderRadius: 'md',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    lineHeight: 'none',
    fontSize: 'sm',
    fontFamily: 'body',
    px: { base: '2', md: '4' },
    h: '9',
    cursor: 'pointer',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    _disabled: {
      opacity: 'disabled',
      cursor: 'not-allowed',
    },
  },
  variants: {
    active: {
      true: {
        bg: 'primary.default',
        color: 'primary.textOnPrimary',
        fontWeight: 'semibold',
        // biome-ignore lint/plugin: 影を解除する none が Panda の shadows トークンにない
        shadow: '[none]',
        _hover: {
          bg: 'primary.default',
          color: 'primary.textOnPrimary',
        },
      },
      false: {
        bg: 'transparent',
        color: 'text.secondary',
        fontWeight: 'normal',
        // biome-ignore lint/plugin: 影を解除する none が Panda の shadows トークンにない
        shadow: '[none]',
        _hover: {
          bg: 'primary.subtleHover',
          color: 'primary.default',
        },
      },
    },
  },
});
