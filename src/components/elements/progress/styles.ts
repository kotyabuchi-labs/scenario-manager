import { css, cva } from '@/styled-system/css';

/**
 * バー形式のルートスタイル
 */
export const progressBarRoot = css({
  w: 'full',
});

/**
 * ラベル行スタイル
 */
export const progressLabel = css({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  mb: '1',
});

/**
 * ラベルテキストスタイル
 */
export const progressLabelText = css({
  fontSize: 'sm',
  color: 'text.body',
});

/**
 * 値テキストスタイル
 */
export const progressValueText = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'primary.500',
});

/**
 * トラックスタイル
 */
export const progressTrack = css({
  w: 'full',
  h: '2',
  bg: 'bg.track',
  borderRadius: 'xs',
  overflow: 'hidden',
});

/**
 * フィルスタイル
 */
export const progressFill = css({
  w: 'var(--progress-value)',
  h: 'full',
  bg: 'primary.500',
  borderRadius: 'xs',
  transitionProperty: 'size',
  transitionDuration: 'slow',
  transitionTimingFunction: 'ease-in-out',
});

/**
 * サークル形式のルートスタイル
 */
export const progressCircleRoot = cva({
  base: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSize: 'var(--progress-circle-size)',
  },
  variants: {
    size: {
      sm: { '--progress-circle-size': 'var(--spacing-12)' },
      md: { '--progress-circle-size': 'var(--spacing-16)' },
      lg: { '--progress-circle-size': 'var(--spacing-20)' },
    },
  },
});

/**
 * サークル背景スタイル
 */
export const progressCircleBg = css({
  position: 'absolute',
  boxSize: 'var(--progress-circle-size)',
  borderRadius: 'full',
  bg: 'bg.track',
});

/**
 * サークル内側スタイル
 */
export const progressCircleInner = css({
  position: 'absolute',
  boxSize: '[calc(var(--progress-circle-size) - var(--spacing-2))]',
  borderRadius: 'full',
  bg: 'white',
});

/**
 * サークル値テキストスタイル
 */
export const progressCircleValue = css({
  position: 'relative',
  color: 'primary.500',
  fontWeight: 'semibold',
});
