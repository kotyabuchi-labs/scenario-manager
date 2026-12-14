'use client';

import * as summaryStyles from '../HistoryYearSummary/styles';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { headingRow } from '@/components/blocks/BrowsePanel/styles';
import {
  PlayHistoryList,
  PlayHistoryRowSkeleton,
} from '@/components/blocks/PlayHistoryRow';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const SUMMARY_TILE_KEYS = [
  'sessionCount',
  'keeperCount',
  'playMinutes',
  'companionCount',
];

/** 履歴一覧の初回表示に使うスケルトン。 */
export const HistoryBrowseSkeleton = () => {
  const { isDetailOpen, isListVisible, isWide } = useTwoPaneState();

  if (isDetailOpen || !isListVisible) return null;

  return (
    <SkeletonStatus
      label="過去のセッションを読み込み中"
      className={styles.historyBrowseSkeleton_layout}
    >
      {isWide !== false ? (
        <div className={styles.historyBrowseSkeleton_sideColumn}>
          <BrowsePanel layout="filter">
            <div className={styles.historyBrowseSkeleton_stack}>
              <div className={styles.historyBrowseSkeleton_navigation}>
                <Skeleton width="64%" height={20} withA11y={false} />
                <Skeleton variant="rectangle" height={176} withA11y={false} />
              </div>
              <Skeleton variant="rectangle" height={112} withA11y={false} />
              <Skeleton variant="rectangle" height={180} withA11y={false} />
            </div>
          </BrowsePanel>
        </div>
      ) : null}
      <BrowsePanel layout="list">
        <div className={styles.historyBrowseSkeleton_stack}>
          <header className={headingRow({ layout: 'list' })}>
            <Skeleton width={200} height={24} withA11y={false} />
          </header>
          <div className={summaryStyles.yearSummary_container}>
            <div className={summaryStyles.yearSummary_grid}>
              {SUMMARY_TILE_KEYS.map((key) => (
                <div key={key} className={summaryStyles.yearSummary_tile}>
                  <Skeleton width="80%" height={18} withA11y={false} />
                  <Skeleton width="45%" height={39} withA11y={false} />
                </div>
              ))}
            </div>
          </div>
          <PlayHistoryList>
            <PlayHistoryRowSkeleton />
            <PlayHistoryRowSkeleton />
            <PlayHistoryRowSkeleton />
          </PlayHistoryList>
        </div>
      </BrowsePanel>
    </SkeletonStatus>
  );
};
