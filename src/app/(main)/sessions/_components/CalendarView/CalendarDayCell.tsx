import { isNil } from 'ramda';

import { CalendarDayEntries } from './CalendarDayEntries';
import * as styles from './styles';

import type { RefCallback } from 'react';
import type {
  CalendarAvailabilityEntry,
  CalendarDay,
  CalendarSessionEntry,
} from '../../calendarMonth';
import type { toListQuery } from '../../routeState';

type CalendarDayCellProps = {
  day: CalendarDay;
  sessions: readonly CalendarSessionEntry[] | undefined;
  availability: readonly CalendarAvailabilityEntry[] | undefined;
  listQuery: ReturnType<typeof toListQuery>;
  highlightedRef: RefCallback<HTMLTableCellElement> | undefined;
};

export const CalendarDayCell = ({
  day,
  sessions = [],
  availability = [],
  listQuery,
  highlightedRef,
}: CalendarDayCellProps) => {
  const { dateKey, isCurrentMonth, isToday, isPast } = day;
  const hasEntries = sessions.length > 0 || availability.length > 0;

  return (
    <td
      ref={highlightedRef}
      className={styles.dayCell_surface}
      data-outside-month={!isCurrentMonth || undefined}
      data-past={isPast || undefined}
      data-has-entries={hasEntries || undefined}
      data-highlighted={!isNil(highlightedRef) || undefined}
    >
      <time
        className={styles.dayCell_number}
        dateTime={dateKey}
        aria-current={isToday ? 'date' : undefined}
      >
        {day.day}
      </time>
      {hasEntries ? (
        <CalendarDayEntries
          dateKey={dateKey}
          sessions={sessions}
          availability={availability}
          listQuery={listQuery}
          listReturnSource="calendar-table"
        />
      ) : null}
    </td>
  );
};
