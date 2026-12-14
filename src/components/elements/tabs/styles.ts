import { css } from '@/styled-system/css';

/**
 * Tabsルートスタイル
 */
export const tabsRoot = css({
  width: 'full',
});

/**
 * アンダーラインインジケーター
 */
export const tabsIndicator = css({
  position: 'absolute',
  bottom: '-0.5',
  left: '0',
  right: '0',
  height: '0.5',
  borderRadius: 'full',
  bg: 'transparent',
  transitionProperty: 'background',
  transitionDuration: 'fast',
});
