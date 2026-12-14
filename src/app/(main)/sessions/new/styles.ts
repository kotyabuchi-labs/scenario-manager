import { css } from '@/styled-system/css';

export const creationSkeletonRoles = css({
  display: 'grid',
  gridTemplateColumns: {
    base: 'minmax(0, 1fr)',
    sm: 'repeat(3, minmax(0, 1fr))',
  },
  gap: '2',
});
