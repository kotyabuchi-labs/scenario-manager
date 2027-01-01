import { DeletionLogHeader } from './_components/DeletionLogHeader';
import * as styles from './_components/styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const SKELETON_CARDS = ['first', 'second', 'third'];

export default function FeedbackDeletionsLoading() {
  return (
    <div className={styles.shell}>
      <BrowsePanel layout="list">
        <div className={styles.content}>
          <DeletionLogHeader />
          <SkeletonStatus label="読み込み中" className={styles.list}>
            {SKELETON_CARDS.map((card) => (
              <Skeleton
                key={card}
                variant="rectangle"
                height={220}
                withA11y={false}
              />
            ))}
          </SkeletonStatus>
        </div>
      </BrowsePanel>
    </div>
  );
}
