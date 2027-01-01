import { css } from '@/styled-system/css';

export const cardFavoriteButton = css({
  position: 'absolute',
  top: '2.5',
  right: '2.5',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: '7',
  h: '7',
  borderRadius: 'xl-plus',
  bg: 'overlay.backdrop',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  cursor: 'pointer',
  zIndex: 'floatingControl',
  _hover: { bg: 'overlay.dark' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const cardFavoriteIcon = css({
  w: '3.5',
  h: '3.5',
  color: 'icon.white',
});

/** @internal Story だけで使う */
export const storyThumbnail = css({
  position: 'relative',
  w: '40',
  h: '24',
  bg: 'bg.subtle',
});
