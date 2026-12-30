import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { Skeleton } from '@/components/elements/skeleton';

export const FeedbackCompactRowSkeleton = () => (
  <li className={browseCompactRow} aria-hidden="true">
    <BrowseCompactRowContent
      leading={
        <Skeleton variant="rectangle" width={36} height={36} withA11y={false} />
      }
      eyebrow={<Skeleton width={84} height={12} withA11y={false} />}
      title={<Skeleton width="84%" height={18} withA11y={false} />}
      summary={<Skeleton width={56} height={14} withA11y={false} />}
    />
  </li>
);
