import { PlayHistoryRowContent } from './PlayHistoryRowContent';
import * as styles from './styles';

import { Skeleton } from '@/components/elements/skeleton';

/** セッション履歴の行が読み込まれるまで領域を確保する。 */
export const PlayHistoryRowSkeleton = () => (
  <li aria-hidden="true">
    <div className={styles.historyRow_link}>
      <PlayHistoryRowContent
        isLoading
        title={
          <>
            <Skeleton width="40%" withA11y={false} />
            <Skeleton width="70%" height={20} withA11y={false} />
          </>
        }
        metadata={<Skeleton width={108} withA11y={false} />}
      />
    </div>
  </li>
);
