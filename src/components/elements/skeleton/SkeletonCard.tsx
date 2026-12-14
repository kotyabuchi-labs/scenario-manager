import { SkeletonStatus } from './SkeletonStatus';
import { Skeleton } from './skeleton';
import * as styles from './styles';

/** カードスケルトンプリセット。 */
export const SkeletonCard = () => (
  <SkeletonStatus label="読み込み中" className={styles.skeleton_cardContainer}>
    <Skeleton variant="rectangle" width="100%" height={120} withA11y={false} />
    <div className={styles.skeleton_cardContent}>
      <Skeleton width={160} height={18} withA11y={false} />
      <div className={styles.skeleton_cardMeta}>
        <Skeleton width={60} height={14} withA11y={false} />
        <Skeleton width={60} height={14} withA11y={false} />
      </div>
      <div className={styles.skeleton_cardTags}>
        <Skeleton width={48} height={20} withA11y={false} />
        <Skeleton width={48} height={20} withA11y={false} />
      </div>
    </div>
  </SkeletonStatus>
);
