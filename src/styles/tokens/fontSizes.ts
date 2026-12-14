import { defineTokens } from '@pandacss/dev';

/**
 * Panda の既定の文字サイズの段（xs〜9xl）に足す段。
 * 既定の段の間にある文字サイズを定義する。
 */
export const fontSizes = defineTokens.fontSizes({
  'xs-minus': { value: '0.6875rem' },
  'xs-plus': { value: '0.8125rem' },
  'sm-plus': { value: '0.9375rem' },
  '2xl-plus': { value: '1.625rem' },
  '3xl-plus': { value: '2rem' },
});
