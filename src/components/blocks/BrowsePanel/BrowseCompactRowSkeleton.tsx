import { BrowseCompactRowContent } from './BrowseCompactRowContent';
import { browseCompactRow } from './styles';

import { DateBlock } from '@/components/elements/DateBlock';
import { Skeleton } from '@/components/elements/skeleton';

/** 左に日付を出す縮めた一覧で、初めて取得するときに出す行のプレースホルダー。 */
export const BrowseCompactRowSkeleton = () => (
  <li className={browseCompactRow} aria-hidden="true">
    <BrowseCompactRowContent
      leading={<DateBlock size="small" isLoading />}
      eyebrow={<Skeleton width={68} height={12} withA11y={false} />}
      title={<Skeleton width={136} height={18} withA11y={false} />}
      summary={<Skeleton width={48} height={14} withA11y={false} />}
    />
  </li>
);
