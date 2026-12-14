import { CalendarDayCell } from './CalendarDayCell';
import * as styles from './styles';

import type { RefCallback } from 'react';
import type {
  CalendarAvailabilityEntry,
  CalendarDay,
  CalendarSessionEntry,
} from '../../calendarMonth';
import type { toListQuery } from '../../routeState';

const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'];

type CalendarMonthTableProps = {
  headingId: string;
  weeks: readonly (readonly CalendarDay[])[];
  sessionEntries: ReadonlyMap<string, readonly CalendarSessionEntry[]>;
  availabilityEntries: ReadonlyMap<
    string,
    readonly CalendarAvailabilityEntry[]
  >;
  listQuery: ReturnType<typeof toListQuery>;
  highlightedDate: string | null;
  scrollToDay: RefCallback<HTMLElement>;
  isBusy: boolean;
};

export const CalendarMonthTable = ({
  headingId,
  weeks,
  sessionEntries,
  availabilityEntries,
  listQuery,
  highlightedDate,
  scrollToDay,
  isBusy,
}: CalendarMonthTableProps) => {
  return (
    <table
      className={styles.monthTable_surface}
      aria-labelledby={headingId}
      aria-busy={isBusy || undefined}
    >
      <thead>
        <tr>
          {WEEKDAYS.map((weekday) => (
            <th
              key={weekday}
              scope="col"
              abbr={`${weekday}曜日`}
              className={styles.monthTable_weekday}
            >
              {weekday}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]?.dateKey} className={styles.monthTable_week}>
            {week.map((day) => {
              const isHighlighted =
                day.isCurrentMonth && day.dateKey === highlightedDate;

              return (
                <CalendarDayCell
                  key={day.dateKey}
                  day={day}
                  sessions={
                    day.isCurrentMonth
                      ? sessionEntries.get(day.dateKey)
                      : undefined
                  }
                  availability={
                    day.isCurrentMonth
                      ? availabilityEntries.get(day.dateKey)
                      : undefined
                  }
                  listQuery={listQuery}
                  highlightedRef={isHighlighted ? scrollToDay : undefined}
                />
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
};
