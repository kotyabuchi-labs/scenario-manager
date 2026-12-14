'use client';

import { useId, useState } from 'react';
import { isNil } from 'ramda';

import { SECTION_LOAD_ERROR } from '../messages';
import * as styles from '../styles';

import { MiniCalendar } from '@/components/blocks/MiniCalendar';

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
        {/* biome-ignore lint/a11y/useSemanticElements: カレンダーの取得結果を段落で通知する */}
        <p role="status" className={styles.emptyStateText}>
          {SECTION_LOAD_ERROR}
        </p>
      </section>
    );
  }

  const month = new Date(`${today}T00:00:00Z`);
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
