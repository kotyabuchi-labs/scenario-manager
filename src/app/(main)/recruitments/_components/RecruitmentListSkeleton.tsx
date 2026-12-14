import {
  browse_cards,
  browse_resultHeader,
  browse_results,
} from './RecruitmentBrowse/styles';
import { RecruitmentCompactRowSkeleton } from './RecruitmentCompactList/RecruitmentCompactRowSkeleton';
import { compactList_rows } from './RecruitmentCompactList/styles';

import { SessionCardSkeleton } from '@/components/blocks/SessionCard';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const CARD_COUNT = 4;
const ROW_COUNT = 6;

export const RecruitmentListSkeleton = ({
  compact = false,
}: {
  compact?: boolean;
}) => (
  <SkeletonStatus
    label="募集を読み込み中"
    className={compact ? undefined : browse_results}
  >
    {compact ? (
      <ul className={compactList_rows}>
        {Array.from({ length: ROW_COUNT }, (_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 固定件数のプレースホルダー
          <RecruitmentCompactRowSkeleton key={index} />
        ))}
      </ul>
    ) : (
      <>
        <div className={browse_resultHeader}>
          <Skeleton width={40} height={20} withA11y={false} />
          <Skeleton
            variant="rectangle"
            width={208}
            height={48}
            withA11y={false}
          />
        </div>
        <div className={browse_cards}>
          {Array.from({ length: CARD_COUNT }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 固定件数のプレースホルダー
            <SessionCardSkeleton key={index} hasDescription />
          ))}
        </div>
      </>
    )}
  </SkeletonStatus>
);
