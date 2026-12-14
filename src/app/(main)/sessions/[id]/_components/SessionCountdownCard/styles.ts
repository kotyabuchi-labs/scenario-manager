import { css } from '@/styled-system/css';

export const card = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  minW: '0',
  p: '5.5',
  bg: 'bg.card',
  borderRadius: '3xl-plus',
});

export const title = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const countdown = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
  lineHeight: 'tight',
});

export const days = css({
  fontSize: '4xl',
  fontVariantNumeric: 'tabular-nums',
  mr: '1',
});

export const schedule = css({ fontSize: 'md', color: 'text.body' });

export const metric = css({
  display: 'flex',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: '1',
  fontSize: 'sm',
  color: 'text.secondary',
  '& > strong': {
    fontSize: 'sm',
    fontWeight: 'semibold',
    color: 'text.body',
  },
});

export const bar = css({
  mt: '1.5',
  '& [role="progressbar"] > div': {
    h: '1.5',
    bg: 'bg.track',
    borderRadius: 'full',
  },
  '& [role="progressbar"] > div > div': {
    bg: 'primary.default',
    borderRadius: 'full',
  },
});
