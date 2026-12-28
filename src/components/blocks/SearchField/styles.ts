import { css } from '@/styled-system/css';

// 消すボタンは自前で出すので、type="search" にブラウザーが付けるものは隠す
export const input = css({
  '&::-webkit-search-cancel-button': { display: 'none' },
});

export const suffix = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
});

export const keycap = css({
  px: '1.5',
  py: '0.5',
  borderRadius: 'md',
  fontFamily: 'body',
  fontWeight: 'medium',
  bg: 'bg.tint',
  color: 'text.body',
  fontSize: 'xs',
});

// 入力欄の右端の「×」。押すと入力中の文字を消す
export const clearButton = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: '7',
  borderRadius: 'full',
  color: 'text.secondary',
  cursor: 'pointer',
  transitionProperty: '[background-color, color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _hover: { bg: 'bg.hover', color: 'text.body' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

// スマホは検索キーで確定するので出さない
export const submitHint = css({
  display: 'none',
  flexShrink: '0',
  alignItems: 'center',
  gap: '1.5',
  fontSize: 'xs',
  color: 'text.secondary',
  md: { display: 'inline-flex' },
});
