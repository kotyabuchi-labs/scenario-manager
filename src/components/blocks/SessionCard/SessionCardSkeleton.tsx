import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { DateBlock } from '@/components/elements/DateBlock';
import { Skeleton } from '@/components/elements/skeleton';

type SessionCardSkeletonProps = {
  layout?: styles.SessionCardLayout;
  hasDescription?: boolean;
  hasAction?: boolean;
};

/** 日付・チップ・見出し・補足情報の位置を保つ読み込み表示。 */
export const SessionCardSkeleton = ({
  layout = 'inline',
  hasDescription = false,
  hasAction = false,
}: SessionCardSkeletonProps) => (
  <Card asChild overflow="visible" padding="none">
    <article
      className={styles.sessionCard_container(layout)}
      aria-hidden="true"
    >
      <DateBlock isLoading />
      <div className={styles.sessionCard_body}>
        <div className={styles.sessionCard_header}>
          <div className={styles.sessionCard_chips}>
            <Skeleton
              variant="circle"
              width={116}
              height={22}
              withA11y={false}
            />
          </div>
          <Skeleton variant="circle" width={52} height={22} withA11y={false} />
        </div>
        <Skeleton width="82%" height={20} withA11y={false} />
        {hasDescription ? (
          <Skeleton width="92%" lines={2} withA11y={false} />
        ) : null}
        <div className={styles.sessionCard_meta}>
          <Skeleton width={48} height={16} withA11y={false} />
          <Skeleton width={56} height={16} withA11y={false} />
          {hasDescription || hasAction ? (
            <Skeleton
              className={styles.sessionCard_metaEnd}
              width={64}
              height={16}
              withA11y={false}
            />
          ) : null}
        </div>
      </div>
    </article>
  </Card>
);
