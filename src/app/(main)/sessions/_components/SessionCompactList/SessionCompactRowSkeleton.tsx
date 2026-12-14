import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { DateBlock } from '@/components/elements/DateBlock';
import { Skeleton } from '@/components/elements/skeleton';

export const SessionCompactRowSkeleton = () => (
  <li className={browseCompactRow} aria-hidden="true">
    <BrowseCompactRowContent
      leading={<DateBlock size="small" isLoading />}
      eyebrow={<Skeleton width={104} height={12} withA11y={false} />}
      title={<Skeleton width={136} height={16} withA11y={false} />}
      summary={<Skeleton width={80} height={12} withA11y={false} />}
    />
  </li>
);
