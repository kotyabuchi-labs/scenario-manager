import * as styles from '../styles';

import { Card } from '@/components/elements/card/card';
import { Skeleton } from '@/components/elements/skeleton';

/** 参加申請カードの読み込み表示。 */
export const ApplicationCardSkeleton = () => (
  <Card asChild className={styles.card_root} padding="none">
    <article aria-hidden="true">
      <div className={styles.card_header}>
        <Skeleton variant="circle" width={44} height={44} withA11y={false} />
        <div className={styles.card_userInfo}>
          <Skeleton width={96} height={16} withA11y={false} />
          <Skeleton width={120} height={12} withA11y={false} />
        </div>
        <Skeleton variant="rectangle" width={64} height={22} withA11y={false} />
      </div>

      <div className={styles.card_message}>
        <Skeleton lines={2} withA11y={false} />
      </div>

      <div className={styles.card_actions}>
        <Skeleton variant="rectangle" width={96} height={40} withA11y={false} />
        <Skeleton
          variant="rectangle"
          width={104}
          height={40}
          withA11y={false}
        />
      </div>
    </article>
  </Card>
);
