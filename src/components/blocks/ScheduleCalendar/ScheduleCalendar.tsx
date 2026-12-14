'use client';

import { createContext, useCallback, useContext } from 'react';
import { DayButton, DayPicker } from 'react-day-picker';
import { CaretLeft, CaretRight } from '@phosphor-icons/react/ssr';
import { format } from 'date-fns';
import { ja } from 'date-fns/locale';

import * as styles from './styles';

import { IconButton } from '@/components/elements/icon-button/icon-button';

import type { ComponentProps } from 'react';

type ScheduleCalendarDay = {
  level: 0 | 1 | 2 | 3;
  lines?: string[];
  caption?: string;
  label: string;
};

type ScheduleCalendarProps = {
  /** 選択中の日付 */
  selectedDates: Date[];
  /** 日付選択コールバック */
  onSelect: (dates: Date[]) => void;
  /** 複数選択可能か */
  multiple?: boolean;
  /** 無効にする日付（過去日など） */
  disabled?: Date[] | ((date: Date) => boolean);
  /** 日付キー（yyyy-MM-dd）ごとの段階と表示内容 */
  days?: Record<string, ScheduleCalendarDay>;
  /** className上書き */
  className?: string;
};

const CalendarDaysContext =
  createContext<ScheduleCalendarProps['days']>(undefined);

const sharedClassNames = {
  months: styles.calendar_months,
  month: styles.calendar_month,
  month_caption: styles.calendar_month_caption,
  caption_label: styles.calendar_caption_label,
  nav: styles.calendar_nav,
  button_previous: styles.calendar_navButton,
  button_next: styles.calendar_navButton,
  weekdays: styles.calendar_weekdays,
  weekday: styles.calendar_weekday,
  weeks: styles.calendar_weeks,
  week: styles.calendar_week,
  month_grid: styles.calendar_month_grid,
  day: styles.calendar_day,
  day_button: styles.calendar_dayButton,
  today: styles.calendar_today,
  disabled: styles.calendar_disabled,
  outside: styles.calendar_outside,
  chevron: styles.calendar_chevron,
} as const;

const mergeClassNames = (baseClassName: string, className?: string): string =>
  className ? `${baseClassName} ${className}` : baseClassName;

/** ナビゲーションボタン（DayPicker の components prop に渡す内部ヘルパー） */
const PreviousMonthButton = (
  props: React.ButtonHTMLAttributes<HTMLButtonElement>,
) => (
  <IconButton asChild variant="subtle" status="secondary" size="sm">
    <button type="button" {...props} aria-label="前の月">
      <CaretLeft weight="bold" aria-hidden />
    </button>
  </IconButton>
);

const NextMonthButton = (
  props: React.ButtonHTMLAttributes<HTMLButtonElement>,
) => (
  <IconButton asChild variant="subtle" status="secondary" size="sm">
    <button type="button" {...props} aria-label="次の月">
      <CaretRight weight="bold" aria-hidden />
    </button>
  </IconButton>
);

const CalendarDayButton = ({
  day,
  modifiers,
  children,
  className,
  'aria-label': defaultLabel,
  ...props
}: ComponentProps<typeof DayButton>) => {
  const days = useContext(CalendarDaysContext);
  const content = modifiers.outside
    ? undefined
    : days?.[format(day.date, 'yyyy-MM-dd')];
  const level = content?.level ?? 0;
  const lines = content?.lines ?? [];
  const background =
    level === 0 && lines.length === 0
      ? styles.calendar_emptyDay
      : styles.calendarLevel({ level });
  const label = content
    ? `${format(day.date, 'M月d日')}${modifiers.today ? '（今日）' : ''} ${content.label}`
    : defaultLabel;

  return (
    <DayButton
      {...props}
      day={day}
      modifiers={modifiers}
      className={mergeClassNames(background, className)}
      aria-label={label}
      data-level={level}
    >
      <span className={styles.calendar_dayNumber} data-day-number>
        {children}
      </span>
      {lines.length > 0 ? (
        <span className={styles.calendar_lines}>
          {lines.map((line) => (
            <span key={line} className={styles.calendar_line}>
              {line}
            </span>
          ))}
        </span>
      ) : null}
      {content?.caption ? (
        <span className={styles.calendar_caption}>{content.caption}</span>
      ) : null}
    </DayButton>
  );
};

const sharedComponents = {
  PreviousMonthButton,
  NextMonthButton,
  DayButton: CalendarDayButton,
} as const;

const pickerClassNames = { root: styles.calendar_root, ...sharedClassNames };

export const ScheduleCalendar = ({
  selectedDates,
  onSelect,
  multiple = true,
  disabled,
  days,
  className,
}: ScheduleCalendarProps) => {
  // 過去日は常に無効
  const defaultDisabled = useCallback((date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date < today;
  }, []);

  const pickerProps = {
    ...(selectedDates[0] ? { defaultMonth: selectedDates[0] } : {}),
    locale: ja,
    navLayout: 'around',
    disabled: disabled ?? defaultDisabled,
    showOutsideDays: true,
    components: sharedComponents,
    classNames: pickerClassNames,
  } as const;

  return (
    <section aria-label="日程候補カレンダー" className={className}>
      <CalendarDaysContext.Provider value={days}>
        {multiple ? (
          <DayPicker
            {...pickerProps}
            mode="multiple"
            selected={selectedDates}
            onSelect={(dates) => onSelect(dates ?? [])}
          />
        ) : (
          <DayPicker
            {...pickerProps}
            mode="single"
            selected={selectedDates[0]}
            onSelect={(date) => onSelect(date ? [date] : [])}
          />
        )}
      </CalendarDaysContext.Provider>
    </section>
  );
};

export type { ScheduleCalendarDay, ScheduleCalendarProps };
