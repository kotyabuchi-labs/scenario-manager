'use client';

import { useId, useState } from 'react';
import { isNil } from 'ramda';

import * as styles from '../styles';

import { MiniCalendar } from '@/components/blocks/MiniCalendar';
import { SectionLoadError } from '@/components/blocks/SectionLoadError';
import { parseCalendarDate } from '@/lib/dateTime';

type HomeCalendarProps = {
  today: string;
  markedDates: readonly string[] | null;
};

/** 取得済みの期間（前月から翌月まで）の開催日を表示する。 */
export const HomeCalendar = ({ today, markedDates }: HomeCalendarProps) => {
  const headingId = useId();
  const [monthOffset, setMonthOffset] = useState(0);

  if (isNil(markedDates)) {
    return (
      <section aria-labelledby={headingId} className={styles.sidebarSection}>
        <h2 id={headingId} className={styles.sidebarHeading}>
          セッションカレンダー
        </h2>
        <SectionLoadError subject="開催日程" />
      </section>
    );
  }

  const month = parseCalendarDate(today);
  month.setUTCMonth(month.getUTCMonth() + monthOffset, 1);

  return (
    <MiniCalendar
      month={month.toISOString().slice(0, 7)}
      today={today}
      markedDates={markedDates}
      onPreviousMonth={
        monthOffset > -1 ? () => setMonthOffset(monthOffset - 1) : undefined
      }
      onNextMonth={
        monthOffset < 1 ? () => setMonthOffset(monthOffset + 1) : undefined
      }
    />
  );
};
