import { css, cva } from '@/styled-system/css';

export type IndicatorTone = 'card' | 'raised' | 'white' | 'muted';

/** 面を置く親。項目の後ろ・親の地の手前に面を重ねる。 */
export const host = css({
  position: 'relative',
  isolation: 'isolate',
});

export const indicator = cva({
  base: {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '[var(--indicator-width)]',
    height: '[var(--indicator-height)]',
    borderRadius: '[var(--indicator-radius)]',
    transform: '[translate(var(--indicator-left), var(--indicator-top))]',
    // biome-ignore lint/plugin: 項目の背面に置く z-index: -1 のトークンがない
    zIndex: '[-1]',
    pointerEvents: 'none',
    '&[data-visible="false"]': { display: 'none' },
    '&[data-animate="true"]': {
      transitionProperty: '[transform,width,height]',
      transitionDuration: 'slow',
      transitionTimingFunction: 'glide',
    },
  },
  variants: {
    tone: {
      card: { bg: 'bg.card' },
      raised: { bg: 'bg.card', boxShadow: 'sm' },
      white: { bg: 'white', boxShadow: 'sm' },
      muted: { bg: 'bg.muted' },
    },
  },
  defaultVariants: { tone: 'card' },
});

/** @internal Story だけで使う */
export const sample_list = css({
  display: 'flex',
  gap: '1',
  p: '1',
  width: 'fit',
  bg: 'bg.muted',
  borderRadius: 'xl',
});

/** @internal Story だけで使う */
export const sample_item = css({
  px: '4',
  py: '2',
  borderRadius: 'lg',
  color: 'text.title',
  fontSize: 'sm',
  cursor: 'pointer',
});
