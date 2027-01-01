import { css, cva } from '@/styled-system/css';

export const elementFrame = cva({
  base: {
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    minH: '18',
    p: '2',
    borderRadius: 'xl-plus',
    bg: 'bg.page',
  },
  variants: {
    /** 画像ができる前も同じ高さにし、できたときに下の内容を動かさない */
    isHeightKept: { true: { h: '45' } },
  },
});

/** 画像の全体を、縦横の比を保って枠に収める。高さを変えたら drawOutline.ts の SHOWN も合わせる */
export const elementPreview = css({
  maxW: 'full',
  maxH: '40',
  objectFit: 'contain',
  borderRadius: 'md',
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
