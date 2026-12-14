import { css } from '@/styled-system/css';

export const stats = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))',
  gap: '3',
});

export const tile = css({
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  px: '4.5',
  py: '5',
  bg: 'bg.card',
  borderRadius: '3xl',
});

export const label = css({ fontSize: 'sm', color: 'text.secondary' });

export const value = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const note = css({
  mt: '1',
  fontSize: 'sm',
  fontWeight: 'normal',
  color: 'text.secondary',
});

export const fullSchedule = css({
  mt: '3',
  p: '4',
  bg: 'bg.card',
  borderRadius: '3xl-minus',
  fontSize: 'sm',
  '& > summary': { cursor: 'pointer' },
  '&[open] > summary': { mb: '3' },
});
