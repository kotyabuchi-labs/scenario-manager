import { css, cva } from '@/styled-system/css';

export const elementFrame = css({
  position: 'relative',
  display: 'grid',
  placeItems: 'center',
  minH: '18',
  p: '3',
  borderRadius: 'xl-plus',
  bg: 'bg.page',
});

/** 選んだ要素の全体を、縦横の比を保って枠に収める */
export const elementPreview = css({
  maxW: 'full',
  maxH: '45',
  objectFit: 'contain',
});

export const elementPlaceholder = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  fontSize: 'xs-plus',
  color: 'text.body',
});

export const elementSummary = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  minW: '0',
});

export const elementLabel = cva({
  base: {
    minW: '0',
    fontSize: 'sm-plus',
    fontWeight: 'semibold',
    color: 'text.title',
  },
  variants: {
    isWrapped: {
      true: { overflowWrap: 'anywhere' },
      false: { truncate: true },
    },
  },
});
