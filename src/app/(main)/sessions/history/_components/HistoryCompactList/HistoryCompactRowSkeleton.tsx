import {
  BrowseCompactRowContent,
  browseCompactRow,
} from '@/components/blocks/BrowsePanel';
import { DateBlock } from '@/components/elements/DateBlock';
import { Skeleton } from '@/components/elements/skeleton';

/** 縮めた履歴を初めて取得するときに使う行のプレースホルダー。 */
export const HistoryCompactRowSkeleton = () => (
  <li className={browseCompactRow} aria-hidden="true">
    <BrowseCompactRowContent
      leading={<DateBlock size="small" isLoading />}
      eyebrow={<Skeleton width={68} height={12} withA11y={false} />}
      title={<Skeleton width={136} height={18} withA11y={false} />}
      summary={<Skeleton width={48} height={14} withA11y={false} />}
    />
  </li>
);
