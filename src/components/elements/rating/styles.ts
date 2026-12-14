import { css, cva } from '@/styled-system/css';

/**
 * Ratingのルートスタイル
 */
export const ratingRoot = css({
  display: 'flex',
  alignItems: 'center',
});

/**
 * 星ボタンのスタイル
 */
export const ratingButton = css({
  p: '0',
  bg: 'transparent',
  border: 'none',
  cursor: 'pointer',
  transitionProperty: '[transform]',
  transitionDuration: 'faster',
  _hover: {
    transform: '[scale(1.1)]',
  },
  _disabled: {
    cursor: 'default',
    _hover: {
      transform: 'none',
    },
  },
});

/**
 * 星アイコンの大きさと色（色はアイコンの currentColor で塗る）
 */
export const ratingIcon = cva({
  variants: {
    size: {
      sm: { boxSize: '4' },
      md: { boxSize: '5' },
      lg: { boxSize: '6' },
    },
    filled: {
      true: { color: 'icon.rating' },
      false: { color: 'icon.muted' },
    },
  },
});
