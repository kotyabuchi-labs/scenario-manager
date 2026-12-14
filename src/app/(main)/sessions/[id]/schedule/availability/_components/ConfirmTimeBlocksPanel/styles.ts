import { css } from '@/styled-system/css';

export const timeBlockListItem = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0,1fr) auto',
  gap: '2',
  alignItems: 'center',
  p: '3',
  borderRadius: 'lg',
  bg: 'bg.cardHover',
});
