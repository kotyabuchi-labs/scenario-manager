import * as styles from './styles';

import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { Skeleton } from '@/components/elements/skeleton';

export const FeedbackCompactRowSkeleton = () => (
  <li className={browseCompactRow} aria-hidden="true">
    <BrowseCompactRowContent
      leading={
        <div className={styles.votes}>
          <Skeleton width={12} height={12} withA11y={false} />
          <Skeleton width={18} height={16} withA11y={false} />
        </div>
      }
      eyebrow={<Skeleton width={84} height={12} withA11y={false} />}
      title={<Skeleton width="84%" height={18} withA11y={false} />}
      summary={<Skeleton width={56} height={14} withA11y={false} />}
    />
  </li>
);
