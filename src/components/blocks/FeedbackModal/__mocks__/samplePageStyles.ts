import { css } from '@/styled-system/css';

export const page = css({
  display: 'grid',
  gap: '4',
  maxW: '4xl',
  p: '6',
  color: 'text.body',
});

export const title = css({ fontSize: 'xl', fontWeight: 'bold' });

export const card = css({
  display: 'grid',
  gap: '3',
  p: '4',
  borderRadius: '3xl',
  bg: 'bg.card',
});

export const image = css({
  w: '60',
  h: '44',
  objectFit: 'cover',
  borderRadius: 'xl',
});

export const actions = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '3',
});

export const emptyArea = css({ h: '10', borderRadius: 'xl', bg: 'bg.subtle' });

/** 地の部分を押して、欄そのものを選べるように余白を取る */
export const scrollArea = css({ h: '30', px: '4', overflowY: 'auto' });

export const icon = css({ color: 'primary.default' });

export const row = css({ py: '2' });
