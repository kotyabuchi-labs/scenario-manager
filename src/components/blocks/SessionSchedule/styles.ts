import { css, cva } from '@/styled-system/css';

export const list = css({
  display: 'grid',
  gap: '1',
  listStyle: 'none',
  m: '0',
  p: '0',
});
export const row = cva({
  base: {
    display: 'grid',
    gridTemplateColumns: '[82px minmax(0,1fr)]',
    gap: '3',
    alignItems: 'end',
    minW: '0',
  },
  variants: {
    size: {
      compact: { fontSize: 'sm' },
      detail: {
        gridTemplateColumns: {
          base: '[90px minmax(0,1fr)]',
          md: '[128px minmax(0,1fr)]',
        },
        gap: '4',
        py: '2.5',
        '& > span:first-child': { fontSize: 'md' },
        '& > span:last-child': { fontSize: 'lg', lineHeight: 'snug' },
      },
    },
  },
  defaultVariants: { size: 'compact' },
});
