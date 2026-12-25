import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { Skeleton } from '@/components/elements/skeleton';

type ReviewCardSkeletonProps = {
  showAuthor?: boolean;
};

/** 読み込み中もレビューの見出し、星評価、本文の位置を確保する。 */
export const ReviewCardSkeleton = ({
  showAuthor = false,
}: ReviewCardSkeletonProps) => (
  <Card className={styles.reviewCard} padding="none">
    <div className={styles.reviewCard_header()}>
      {showAuthor ? (
        <div className={styles.reviewCard_author}>
          <Skeleton variant="circle" width={36} withA11y={false} />
          <Skeleton width={82} height={20} withA11y={false} />
          <Skeleton width={32} withA11y={false} />
        </div>
      ) : (
        <div className={styles.reviewCard_scenario}>
          <Skeleton width="75%" height={20} withA11y={false} />
          <Skeleton width="60%" withA11y={false} />
        </div>
      )}
      <Skeleton
        className={styles.reviewCard_stars}
        width={80}
        withA11y={false}
      />
    </div>
    <Skeleton lines={2} withA11y={false} />
  </Card>
);
