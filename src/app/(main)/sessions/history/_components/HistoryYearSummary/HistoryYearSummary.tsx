import { isNil } from 'ramda';

import * as styles from './styles';

import { RetryButton } from '@/components/elements/retry-button';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

import type { HistoryOverview } from '../../../interface';

type HistoryYearSummaryProps = {
  summary?: HistoryOverview['summary'];
  isLoading: boolean;
  isError: boolean;
  isRetrying?: boolean;
  onRetry?: () => void;
};

const MINUTES_PER_HOUR = 60;
const SUMMARY_STATS = [
  { key: 'sessionCount', label: '今年遊んだセッション', unit: '回' },
  { key: 'keeperCount', label: 'GMをした回数', unit: '回' },
  { key: 'playMinutes', label: '遊んだ時間', unit: '時間' },
  { key: 'companionCount', label: 'いっしょに遊んだ人', unit: '人' },
] as const;

/** 今年のセッション履歴を4つの指標で表示する。 */
export const HistoryYearSummary = ({
  summary,
  isLoading,
  isError,
  isRetrying = false,
  onRetry,
}: HistoryYearSummaryProps) => {
  if (!isLoading && !isError && isNil(summary)) return null;

  return (
    <section aria-label="今年のまとめ" className={styles.yearSummary_container}>
      {isLoading ? (
        <SkeletonStatus
          label="今年のまとめを読み込み中"
          className={styles.yearSummary_grid}
        >
          {SUMMARY_STATS.map(({ key }) => (
            <div key={key} className={styles.yearSummary_tile}>
              <Skeleton width="80%" height={18} withA11y={false} />
              <Skeleton width="45%" height={39} withA11y={false} />
            </div>
          ))}
        </SkeletonStatus>
      ) : isError ? (
        <div role="alert" className={styles.yearSummary_notice}>
          <p>今年のまとめを取得できませんでした</p>
          {onRetry ? (
            <RetryButton onClick={onRetry} loading={isRetrying} />
          ) : null}
        </div>
      ) : !isNil(summary) ? (
        <dl className={styles.yearSummary_grid}>
          {SUMMARY_STATS.map(({ key, label, unit }) => (
            <div key={key} className={styles.yearSummary_tile}>
              <dt className={styles.yearSummary_label}>{label}</dt>
              <dd className={styles.yearSummary_value}>
                <strong className={styles.yearSummary_number}>
                  {key === 'playMinutes'
                    ? Math.round(summary.playMinutes / MINUTES_PER_HOUR)
                    : summary[key]}
                </strong>
                <span>{unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
};

export type { HistoryYearSummaryProps };
