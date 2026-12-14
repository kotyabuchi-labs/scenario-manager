import { cva } from '@/styled-system/css';

export const categoryMarker = cva({
  base: {
    display: 'inline-block',
    flexShrink: '0',
    borderRadius: 'xs',
  },
  variants: {
    category: {
      all: { bg: 'neutral.solid' },
      BUG: { bg: 'error.default' },
      FEATURE: { bg: 'purple.default' },
      UI_UX: { bg: 'info.default' },
      OTHER: { bg: 'neutral.tint' },
    },
    size: {
      sm: { w: '2', h: '2' },
      md: { w: '2.5', h: '2.5' },
    },
  },
  defaultVariants: {
    size: 'sm',
  },
});
