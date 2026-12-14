import { css } from '@/styled-system/css';

/**
 * Tooltipコンテンツスタイル
 */
export const tooltipContent = css({
  bg: 'neutral.solid',
  color: 'white',
  py: '1.5',
  px: '2.5',
  borderRadius: 'md',
  fontSize: 'xs',
  maxWidth: '50',
  // biome-ignore lint/plugin: ツールチップの層を sticky（100）より下に保つ。
  zIndex: '[50]',
});

/**
 * Tooltip矢印スタイル
 */
export const tooltipArrowTip = css({
  '--arrow-size': 'var(--spacing-2)',
  '--arrow-background': 'token(colors.neutral.solid)',
});
