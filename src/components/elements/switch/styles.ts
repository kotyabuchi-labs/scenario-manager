import { css, cva } from '@/styled-system/css';

/**
 * Switchのルートスタイル
 */
export const switchRoot = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    gap: '2',
    cursor: 'pointer',
    _disabled: {
      cursor: 'not-allowed',
      opacity: 'disabled',
    },
  },
  variants: {
    unavailable: {
      true: { cursor: 'not-allowed', opacity: 'disabled' },
    },
  },
});

/**
 * Switchのコントロールスタイル
 */
export const switchControl = css({
  position: 'relative',
  w: '11',
  h: '6',
  borderRadius: 'full',
  bg: 'bg.track',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  _checked: {
    bg: 'primary.default',
  },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

/**
 * Switchのサムスタイル
 */
export const switchThumb = css({
  position: 'absolute',
  // 地（高さ 24px）の上下左右に 2px ずつ空けて、つまみを中央に置く
  top: '0.5',
  left: '0.5',
  w: '5',
  h: '5',
  borderRadius: 'lg-plus',
  bg: 'white',
  boxShadow: 'md',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  _checked: {
    transform: '[translateX(20px)]',
  },
});

/**
 * Switchのラベルスタイル
 */
export const switchLabel = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.secondary',
  letterSpacing: 'slightlyLoose',
  _disabled: {
    color: 'text.placeholder',
  },
});
