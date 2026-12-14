import { SkeletonStatus } from './SkeletonStatus';
import { Skeleton } from './skeleton';
import * as styles from './styles';

/** アバタースケルトンプリセット。 */
export const SkeletonAvatar = () => (
  <SkeletonStatus
    label="読み込み中"
    className={styles.skeleton_avatarContainer}
  >
    <Skeleton variant="circle" width={48} height={48} withA11y={false} />
    <div className={styles.skeleton_avatarTextContainer}>
      <Skeleton width={120} height={14} withA11y={false} />
      <Skeleton width={80} height={12} withA11y={false} />
    </div>
  </SkeletonStatus>
);
