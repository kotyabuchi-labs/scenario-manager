import { css } from '@/styled-system/css';

/**
 * Paginationのルートスタイル
 */
export const paginationRoot = css({
  display: 'flex',
  gap: '1',
  alignItems: 'center',
});

/**
 * 省略記号スタイル
 */
export const paginationEllipsis = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: 'control.xs',
  h: 'control.xs',
  color: 'text.secondary',
  fontSize: 'sm',
});
