import { SessionCompactRowSkeleton } from './SessionCompactRowSkeleton';
import * as styles from './styles';

import { SkeletonStatus } from '@/components/elements/skeleton';

export const SessionCompactRowsSkeleton = () => (
  <SkeletonStatus label="セッションを読み込み中">
    <ul className={styles.compactList_rows}>
      <SessionCompactRowSkeleton />
      <SessionCompactRowSkeleton />
      <SessionCompactRowSkeleton />
    </ul>
  </SkeletonStatus>
);
