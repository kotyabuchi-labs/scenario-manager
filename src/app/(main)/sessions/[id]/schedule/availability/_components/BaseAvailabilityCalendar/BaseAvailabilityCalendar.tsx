import { useId } from 'react';

import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { ScheduleCalendar } from '@/components/blocks/ScheduleCalendar';
import { calendarLevel } from '@/components/blocks/ScheduleCalendar/styles';

import type { ScheduleCalendarDay } from '@/components/blocks/ScheduleCalendar';

type BaseAvailabilityCalendarProps = {
  selectedDate: Date | null;
  onSelectDate: (date: Date | null) => void;
  days: Record<string, ScheduleCalendarDay>;
  legendItems: ReadonlyArray<{
    level: ScheduleCalendarDay['level'];
    label: string;
  }>;
  legendLabel: string;
  title: string;
  headingId?: string;
};

export const BaseAvailabilityCalendar = ({
  selectedDate,
  onSelectDate,
  days,
  legendItems,
  legendLabel,
  title,
  headingId,
}: BaseAvailabilityCalendarProps) => {
  const defaultHeadingId = useId();

  return (
    <BrowsePanel aria-labelledby={headingId ?? defaultHeadingId}>
      <div className={styles.calendarShell}>
        <BrowsePanelHeader id={headingId ?? defaultHeadingId} title={title} />

        <ul className={styles.calendarLegend} aria-label={legendLabel}>
          {legendItems.map(({ level, label }) => (
            <li key={level} className={styles.legendItem}>
              <span
                className={`${styles.legendSwatch} ${calendarLevel({ level })}`}
                aria-hidden="true"
              />
              {label}
            </li>
          ))}
        </ul>

        <ScheduleCalendar
          selectedDates={selectedDate ? [selectedDate] : []}
          onSelect={(dates) => onSelectDate(dates[0] ?? null)}
          multiple={false}
          days={days}
        />
      </div>
    </BrowsePanel>
  );
};
