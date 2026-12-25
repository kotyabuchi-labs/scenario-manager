import { css } from '@/styled-system/css';

export const ratingInput = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const ratingInput_label = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.body',
  letterSpacing: 'slightlyLoose',
});

export const ratingInput_row = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2.5',
});

export const ratingInput_stars = css({
  display: 'flex',
  gap: '0.5',
});

export const ratingInput_star = css({
  p: '1',
  borderRadius: 'lg',
  color: 'icon.muted',
  cursor: 'pointer',
  transitionProperty: '[background-color]',
  transitionDuration: 'fast',
  _hover: { bg: 'bg.subtle' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0' },
  '&[data-highlighted]': { color: 'icon.rating' },
  // 色だけでなく、塗りの有無でも付けた星を見分けられるようにする
  '&[data-highlighted] svg:first-child, &:not([data-highlighted]) svg:last-child':
    { display: 'none' },
});
