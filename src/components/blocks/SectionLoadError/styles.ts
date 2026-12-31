import { cva } from '@/styled-system/css';

export const loadError = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3',
    fontSize: 'sm',
    color: 'text.secondary',
  },
  variants: {
    align: {
      center: { alignItems: 'center', py: '6', textAlign: 'center' },
      start: { alignItems: 'flex-start' },
    },
  },
});
