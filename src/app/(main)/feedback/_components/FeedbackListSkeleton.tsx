import { cards } from './FeedbackBrowse/styles';
import { FeedbackCardSkeleton } from './FeedbackCard/FeedbackCardSkeleton';
import { FeedbackCompactRowSkeleton } from './FeedbackCompactList/FeedbackCompactRowSkeleton';

import { browseCompactRows } from '@/components/blocks/BrowsePanel';
import { SkeletonStatus } from '@/components/elements/skeleton';

const CARD_COUNT = 4;
const ROW_COUNT = 6;

export const FeedbackListSkeleton = ({
  compact = false,
}: {
  compact?: boolean;
}) => (
  <SkeletonStatus label="フィードバックを読み込み中">
    {compact ? (
      <ul className={browseCompactRows}>
        {Array.from({ length: ROW_COUNT }, (_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 固定件数のプレースホルダー
          <FeedbackCompactRowSkeleton key={index} />
        ))}
      </ul>
    ) : (
      <div className={cards}>
        {Array.from({ length: CARD_COUNT }, (_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 固定件数のプレースホルダー
          <FeedbackCardSkeleton key={index} />
        ))}
      </div>
    )}
  </SkeletonStatus>
);
