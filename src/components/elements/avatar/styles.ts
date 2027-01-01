import { css, cva } from '@/styled-system/css';

import type { RecipeVariantProps } from '@/styled-system/css';

/** アバターのサイズと形。 */
export const avatar = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: '0',
  },
  variants: {
    size: {
      xs: {
        width: '6',
        height: '6',
        fontSize: 'labelSmall',
      },
      sm: {
        width: '7',
        height: '7',
        fontSize: 'xs',
      },
      md: {
        width: '9',
        height: '9',
        fontSize: 'sm',
      },
      'md-plus': {
        width: '10',
        height: '10',
        fontSize: 'md',
      },
      lg: {
        width: '11',
        height: '11',
        fontSize: 'md',
      },
      xl: {
        width: '16',
        height: '16',
        fontSize: '2xl',
      },
      'xl-plus': {
        width: '18',
        height: '18',
        fontSize: '2xl',
      },
      '2xl': {
        width: '25',
        height: '25',
        fontSize: '4xl',
      },
    },
    shape: {
      circle: { borderRadius: 'full' },
      square: {},
    },
  },
  compoundVariants: [
    { size: 'xs', shape: 'square', css: { borderRadius: 'lg' } },
    { size: 'sm', shape: 'square', css: { borderRadius: 'lg-plus' } },
    { size: 'md', shape: 'square', css: { borderRadius: 'xl' } },
    { size: 'md-plus', shape: 'square', css: { borderRadius: 'xl' } },
    { size: 'lg', shape: 'square', css: { borderRadius: 'xl-plus' } },
    { size: 'xl', shape: 'square', css: { borderRadius: '3xl-minus' } },
    { size: 'xl-plus', shape: 'square', css: { borderRadius: '3xl-minus' } },
    { size: '2xl', shape: 'square', css: { borderRadius: '3xl-plus' } },
  ],
  defaultVariants: {
    size: 'md',
    shape: 'circle',
  },
});

/**
 * フォールバック表示のスタイル
 */
export const avatarFallback = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 'full',
    height: 'full',
  },
  variants: {
    tone: {
      primary: { bg: 'primary.subtle', color: 'primary.text' },
      neutral: { bg: 'bg.muted', color: 'text.secondary' },
    },
  },
});

/** イニシャルのスタイル。 */
export const avatarInitial = css({
  color: 'text.title',
  fontWeight: 'bold',
  lineHeight: 'none',
});

/** @internal Story だけで使う */
export const avatarStory_row = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
});

/** @internal Story だけで使う */
export const avatarStory_grid = css({
  display: 'grid',
  gap: '4',
});

/**
 * 画像のスタイル
 */
export const avatarImage = cva({
  base: {
    width: 'full',
    height: 'full',
    objectFit: 'cover',
  },
});

export type AvatarVariants = RecipeVariantProps<typeof avatar> &
  RecipeVariantProps<typeof avatarFallback>;
