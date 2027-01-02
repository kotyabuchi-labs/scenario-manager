import { SessionCompactRowSkeleton } from './SessionCompactRowSkeleton';

import { browseCompactRows } from '@/components/blocks/BrowsePanel';
import { SkeletonStatus } from '@/components/elements/skeleton';

export const SessionCompactRowsSkeleton = () => (
  <SkeletonStatus label="セッションを読み込み中">
    <ul className={browseCompactRows}>
      <SessionCompactRowSkeleton />
      <SessionCompactRowSkeleton />
      <SessionCompactRowSkeleton />
    </ul>
  </SkeletonStatus>
);
