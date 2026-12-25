import { css, cva } from '@/styled-system/css';

/** 大きさは投票ボタンに合わせ、押せないので枠とホバーを付けない */
export const voteCount = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5',
    borderRadius: '2xl',
    bg: 'bg.sunken',
    color: 'text.title',
    fontSize: 'lg',
    fontWeight: 'bold',
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 'none',
  },
  variants: {
    size: {
      default: { w: '16', py: '4' },
      large: { w: '20', h: '24', borderRadius: '3xl-minus', fontSize: 'xl' },
    },
  },
  defaultVariants: { size: 'default' },
});

export const voteCount_unit = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  lineHeight: 'tight',
});
