import { ApplicationCardSkeleton } from './_components/ApplicationCardSkeleton';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const placeholderCards = [1, 2, 3, 4];

export default function ApplicationsLoading() {
  return (
    <SkeletonStatus label="申請を読み込み中" className={styles.layoutContainer}>
      <div className={styles.pageGrid}>
        <BrowsePanel layout="filter">
          <Skeleton variant="rectangle" height={160} withA11y={false} />
        </BrowsePanel>

        <BrowsePanel layout="list">
          <div className={styles.approval_content}>
            <Skeleton width={144} height={32} withA11y={false} />
            <div className={styles.approval_grid}>
              {placeholderCards.map((card) => (
                <ApplicationCardSkeleton key={card} />
              ))}
            </div>
          </div>
        </BrowsePanel>
      </div>
    </SkeletonStatus>
  );
}
