import { CalendarDayEntries } from './CalendarDayEntries';
import * as styles from './styles';

import { DateBlock } from '@/components/elements/DateBlock';

import type { RefCallback } from 'react';
import type {
  CalendarAvailabilityEntry,
  CalendarDay,
  CalendarSessionEntry,
} from '../../calendarMonth';
import type { toListQuery } from '../../routeState';

type CalendarAgendaProps = {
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

/** 当月の日程と提出済みスケジュールがある日を、日付順に並べる。 */
export const CalendarAgenda = ({
  weeks,
  sessionEntries,
  availabilityEntries,
  listQuery,
  highlightedDate,
  scrollToDay,
  isBusy,
}: CalendarAgendaProps) => {
  const days = weeks
    .flat()
    .filter(
      ({ dateKey, isCurrentMonth }) =>
        isCurrentMonth &&
        (sessionEntries.has(dateKey) || availabilityEntries.has(dateKey)),
    );

  if (days.length === 0) return null;

  return (
    // biome-ignore lint/a11y/useSemanticElements: マーカーを消してもSafariでリストとして読み上げるため、role="list" を明示する。
    <ol
      // biome-ignore lint/a11y/noRedundantRoles: 同上（Safari は list-style: none の ol をリストとして読み上げない）。
      role="list"
      className={styles.agenda_list}
      aria-label="日ごとの予定"
      aria-busy={isBusy || undefined}
    >
      {days.map(({ dateKey, isPast }) => {
        const isHighlighted = dateKey === highlightedDate;

        return (
          <li
            key={dateKey}
            ref={isHighlighted ? scrollToDay : undefined}
            className={styles.agenda_day}
            data-past={isPast || undefined}
            data-highlighted={isHighlighted || undefined}
          >
            <DateBlock date={dateKey} size="small" />
            <CalendarDayEntries
              dateKey={dateKey}
              sessions={sessionEntries.get(dateKey) ?? []}
              availability={availabilityEntries.get(dateKey) ?? []}
              listQuery={listQuery}
              listReturnSource="calendar-agenda"
            />
          </li>
        );
      })}
    </ol>
  );
};
