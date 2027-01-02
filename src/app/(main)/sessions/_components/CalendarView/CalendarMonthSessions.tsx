import { useId } from 'react';
import { isNil } from 'ramda';

import { getUpcomingSectionTitle } from '../../upcomingGroups';
import { SessionCompactGroup } from '../SessionCompactList/SessionCompactGroup';
import { SessionCompactGroupHeading } from '../SessionCompactList/SessionCompactGroupHeading';
import { SessionCompactRow } from '../SessionCompactList/SessionCompactRow';
import { SessionCompactRowsSkeleton } from '../SessionCompactList/SessionCompactRowsSkeleton';
import * as compactStyles from '../SessionCompactList/styles';
import * as styles from './styles';

import {
  browseCompactNotice,
  browseCompactRows,
} from '@/components/blocks/BrowsePanel';
import { RetryButton } from '@/components/elements/retry-button';

import type { ComponentProps } from 'react';
import type { getCalendarMonthSessions } from '../../calendarMonth';

type CalendarMonthSessionsProps = {
  listQuery: string;
  scheduled:
    | {
        rows: ReturnType<typeof getCalendarMonthSessions>;
        isLoading: boolean;
        isEmpty: boolean;
        isError: boolean;
        isRetrying: boolean;
        onRetry: () => void;
      }
    | undefined;
  unscheduled:
    | Pick<ComponentProps<typeof SessionCompactGroup>, 'group' | 'query'>
    | undefined;
};

/** 月の確定日程と、日程調整・募集中のセッションを組ごとに表示する。 */
export const CalendarMonthSessions = ({
  listQuery,
  scheduled,
  unscheduled,
}: CalendarMonthSessionsProps) => {
  const headingId = useId();
  const scheduledTitle = getUpcomingSectionTitle('scheduled');
  // 空の月は表の上の文で伝えるので、ほかの組があれば「参加予定」の組を出さない
  const visibleScheduled =
    scheduled?.isEmpty && !isNil(unscheduled) ? undefined : scheduled;
  const scheduledCount =
    visibleScheduled?.isLoading || visibleScheduled?.isError
      ? undefined
      : visibleScheduled?.rows.length;
  const asideClassName = unscheduled
    ? styles.monthSessions_aside
    : `${styles.monthSessions_aside} ${styles.monthSessions_desktopOnly}`;

  return (
    <aside aria-labelledby={headingId} className={asideClassName}>
      <h2 id={headingId} className={styles.calendar_title}>
        この月のセッション
      </h2>
      {visibleScheduled ? (
        <section
          aria-label={scheduledTitle}
          className={`${compactStyles.compactGroup_section} ${styles.monthSessions_desktopOnly}`}
        >
          <SessionCompactGroupHeading
            title={scheduledTitle}
            count={scheduledCount}
          />
          {visibleScheduled.isLoading ? <SessionCompactRowsSkeleton /> : null}
          {visibleScheduled.rows.length > 0 ? (
            <ul className={browseCompactRows}>
              {visibleScheduled.rows.map(({ session, date }) => (
                <li key={session.gameSessionId}>
                  <SessionCompactRow
                    session={session}
                    date={date}
                    listQuery={listQuery}
                  />
                </li>
              ))}
            </ul>
          ) : null}
          {visibleScheduled.isError ? (
            <div className={browseCompactNotice}>
              <p>この月のセッションを取得できませんでした。</p>
              <RetryButton
                onClick={visibleScheduled.onRetry}
                loading={visibleScheduled.isRetrying}
              />
            </div>
          ) : null}
          {visibleScheduled.isEmpty ? (
            <p className={browseCompactNotice}>
              この月に日程が決まったセッションはありません
            </p>
          ) : null}
        </section>
      ) : null}
      {unscheduled ? (
        <SessionCompactGroup
          key={unscheduled.group}
          group={unscheduled.group}
          query={unscheduled.query}
          listQuery={listQuery}
          showCount
        />
      ) : null}
    </aside>
  );
};
