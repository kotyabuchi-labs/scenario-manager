import { voteButton } from '../VoteButton/styles';
import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { Skeleton } from '@/components/elements/skeleton';

export const FeedbackCardSkeleton = () => (
  <Card asChild overflow="visible" padding="none" radius="md">
    <article className={styles.card_container} aria-hidden="true">
      <div className={voteButton()} inert>
        <Skeleton width={18} height={18} withA11y={false} />
        <Skeleton width={22} height={18} withA11y={false} />
      </div>
      <div className={styles.card_body}>
        <div className={styles.card_badges}>
          <Skeleton variant="circle" width={52} height={22} withA11y={false} />
          <Skeleton width={60} height={14} withA11y={false} />
        </div>
        <Skeleton width="78%" height={21} withA11y={false} />
        <Skeleton width="92%" lines={2} withA11y={false} />
        <div className={styles.card_metadata}>
          <Skeleton width={52} height={14} withA11y={false} />
          <Skeleton width={44} height={14} withA11y={false} />
          <Skeleton width={28} height={14} withA11y={false} />
        </div>
      </div>
    </article>
  </Card>
);
