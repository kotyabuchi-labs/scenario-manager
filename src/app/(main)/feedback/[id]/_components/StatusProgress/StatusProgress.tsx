import { useId } from 'react';
import { Check, GitMerge, X } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { buildFeedbackDetailHref } from '../../../feedbackSearchUrl';
import { getStatusLabel } from '../../../helpers';
import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { formatCompactDateJst } from '@/lib/formatters';

import type { StatusProgressModel } from '../../viewModel';

type StatusProgressProps = {
  progress: StatusProgressModel;
  listQuery?: string;
};

// 到達済みだけにチェックを入れる。現在の段階は塗りの丸だけで示す
const stepMarkers = {
  reached: <Check weight="bold" />,
  current: null,
  upcoming: null,
};

/** 投稿の対応状況と、各段階に到達した日を表示する。 */
export const StatusProgress = ({
  progress,
  listQuery = '',
}: StatusProgressProps) => {
  const headingId = useId();

  return (
    <Card asChild padding="lg">
      <section aria-labelledby={headingId} className={styles.progress_section}>
        <h2 id={headingId} className={styles.progress_title}>
          対応の状況
        </h2>
        {progress.kind === 'steps' ? (
          // biome-ignore lint/a11y/noRedundantRoles lint/a11y/useSemanticElements: マーカーを消してもSafariでリストとして読み上げる。
          <ol role="list" className={styles.progress_steps}>
            {progress.steps.map(({ status, state, changedAt }) => (
              <li
                key={status}
                aria-current={state === 'current' ? 'step' : undefined}
                data-state={state}
                className={styles.progress_step}
              >
                <span aria-hidden="true" className={styles.progress_track}>
                  <span
                    className={
                      state === 'upcoming'
                        ? styles.progress_upcomingMarker
                        : styles.progress_reachedMarker
                    }
                  >
                    {stepMarkers[state]}
                  </span>
                </span>
                <div className={styles.progress_stepContent}>
                  <span className={styles.progress_stepLabel({ state })}>
                    {getStatusLabel(status)}
                  </span>
                  <div className={styles.progress_note}>
                    {state === 'current' ? <span>現在</span> : null}
                    {state === 'upcoming' ? <span>まだ</span> : null}
                    {state === 'reached' && isNil(changedAt) ? (
                      <span>到達済み</span>
                    ) : null}
                    {!isNil(changedAt) ? (
                      <time dateTime={changedAt}>
                        {formatCompactDateJst(changedAt)}
                      </time>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className={styles.progress_step}>
            <span
              aria-hidden="true"
              className={styles.progress_statusMarker(progress.status)}
            >
              {progress.status === 'DUPLICATE' ? <GitMerge /> : <X />}
            </span>
            <div className={styles.progress_closedContent}>
              <span className={styles.progress_stepLabel({ state: 'current' })}>
                {getStatusLabel(progress.status)}
              </span>
              {!isNil(progress.changedAt) ? (
                <time
                  dateTime={progress.changedAt}
                  className={styles.progress_note}
                >
                  {formatCompactDateJst(progress.changedAt)}
                </time>
              ) : null}
              {progress.status === 'DUPLICATE' &&
              !isNil(progress.mergedIntoId) ? (
                <Link
                  href={buildFeedbackDetailHref(
                    progress.mergedIntoId,
                    listQuery,
                  )}
                  className={styles.progress_mergeLink}
                >
                  統合先を見る
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </Card>
  );
};

export type { StatusProgressProps };
