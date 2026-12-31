import * as styles from './_components/styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const SKELETON_CARDS = ['first', 'second', 'third'];

export default function FeedbackDeletionsLoading() {
  return (
    <SkeletonStatus label="読み込み中" className={styles.shell}>
      <BrowsePanel layout="list">
        <div className={styles.content}>
          <Skeleton width={120} height={36} withA11y={false} />
          <Skeleton width={240} height={32} withA11y={false} />
          <div className={styles.list}>
            {SKELETON_CARDS.map((card) => (
              <Skeleton
                key={card}
                variant="rectangle"
                height={220}
                withA11y={false}
              />
            ))}
          </div>
        </div>
      </BrowsePanel>
    </SkeletonStatus>
  );
}
