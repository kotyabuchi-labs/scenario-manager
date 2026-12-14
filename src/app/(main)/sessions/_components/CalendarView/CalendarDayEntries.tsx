import { useId } from 'react';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { formatSessionDateLong } from '@/lib/sessionSchedule';

import type { Route } from 'next';
import type {
  CalendarAvailabilityEntry,
  CalendarSessionEntry,
} from '../../calendarMonth';
import type { toListQuery } from '../../routeState';

type CalendarDayEntriesProps = {
  dateKey: string;
  sessions: readonly CalendarSessionEntry[];
  availability: readonly CalendarAvailabilityEntry[];
  listQuery: ReturnType<typeof toListQuery>;
  listReturnSource: 'calendar-table' | 'calendar-agenda';
};

/** 表と日ごとの一覧で同じ日程リンクと提出済みスケジュールを表示する。 */
export const CalendarDayEntries = ({
  dateKey,
  sessions,
  availability,
  listQuery,
  listReturnSource,
}: CalendarDayEntriesProps) => {
  const listId = useId();
  const dateLabel = sessions.length > 0 ? formatSessionDateLong(dateKey) : '';

  return (
    // biome-ignore lint/a11y/noRedundantRoles lint/a11y/useSemanticElements: マーカーを消してもSafariでリストとして読み上げる。
    <ul className={styles.dayEntries_list} role="list">
      {sessions.map(({ gameSessionId, title, timeLabel, startsAt }) => {
        const key = `${gameSessionId}-${startsAt}-${timeLabel}`;
        const dateId = `${listId}-${key}-date`;
        const textId = `${listId}-${key}-text`;

        return (
          <li key={key}>
            <Link
              className={styles.dayEntries_session}
              href={`/sessions/${gameSessionId}${listQuery}` as Route}
              prefetch={false}
              aria-labelledby={`${dateId} ${textId}`}
              data-list-return-source={`${listReturnSource}-${dateKey}-${startsAt ?? 'date-only'}`}
            >
              <span id={dateId} className={styles.srOnly}>
                {dateLabel}
              </span>
              <span id={textId}>
                {isNil(timeLabel) ? title : `${timeLabel} ${title}`}
              </span>
            </Link>
          </li>
        );
      })}
      {availability.map(
        ({ gameSessionId, title, timeLabel, startAt, endAt }) => (
          <li key={`${gameSessionId}-${startAt}-${endAt}`}>
            <span className={styles.dayEntries_availability}>
              <span className={styles.srOnly}>{'出したスケジュール '}</span>
              {`${timeLabel} ${title}`}
            </span>
          </li>
        ),
      )}
    </ul>
  );
};
