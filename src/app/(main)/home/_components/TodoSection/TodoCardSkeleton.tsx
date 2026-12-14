import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { Skeleton } from '@/components/elements/skeleton';

/** ホームで対応が必要な項目のカードの読み込み表示。 */
export const TodoCardSkeleton = () => (
  <Card asChild padding="sm" className={styles.card}>
    <li aria-hidden="true">
      <div className={styles.card_header}>
        <Skeleton variant="circle" width={32} withA11y={false} />
        <Skeleton width={96} height={16} withA11y={false} />
      </div>
      <Skeleton width="80%" height={16} withA11y={false} />
      <Skeleton width="95%" height={16} withA11y={false} />
      <Skeleton
        className={styles.card_action}
        variant="rectangle"
        width={112}
        height="var(--sizes-control-xs)"
        withA11y={false}
      />
    </li>
  </Card>
);
