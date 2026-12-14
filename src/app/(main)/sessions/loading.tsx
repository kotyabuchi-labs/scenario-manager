import * as styles from './styles';

import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export default function Loading() {
  return (
    <SkeletonStatus label="読み込み中" className={styles.loadingStack}>
      <Skeleton width={192} height={28} withA11y={false} />
      <Skeleton variant="rectangle" height={120} withA11y={false} />
      <Skeleton variant="rectangle" height={160} withA11y={false} />
    </SkeletonStatus>
  );
}
