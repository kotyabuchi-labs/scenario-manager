import { useId } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react/ssr';
import Link, { type LinkProps } from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { parseCalendarDate } from '@/lib/dateTime';

type MiniCalendarProps = {
  /** 表示する月（YYYY-MM） */
  month: string;
  /** サーバーで確定した日本時間の日付（YYYY-MM-DD） */
  today: string;
  /** 開催日として印を付ける日本時間の日付（YYYY-MM-DD） */
  markedDates: readonly string[];
  /** 省略すると前の月へ移動できない */
  onPreviousMonth?: (() => void) | undefined;
  /** 省略すると次の月へ移動できない */
  onNextMonth?: (() => void) | undefined;
  /** 日付リンクの行き先を返す。省略すると日付のみ表示する */
  getDateHref?: (date: string) => LinkProps<string>['href'];
  /** 日付リンクから遷移するときに呼ぶ */
  onDateNavigate?: (() => void) | undefined;
};

const DAY_LABELS = ['月', '火', '水', '木', '金', '土', '日'];
const DAYS_PER_WEEK = DAY_LABELS.length;
const CALENDAR_WEEKS = 6;

/** 日程の印を表示する月曜始まりのカレンダー。 */
export const MiniCalendar = ({
  month,
  today,
  markedDates,
  onPreviousMonth,
  onNextMonth,
  getDateHref,
  onDateNavigate,
}: MiniCalendarProps) => {
  const monthHeadingId = useId();

  // 渡された年月を UTC 上の暦として扱い、閲覧者のタイムゾーンに依存させない。
  const monthStart = parseCalendarDate(`${month}-01`);
  const year = monthStart.getUTCFullYear();
  const monthIndex = monthStart.getUTCMonth();
  const leadingDays =
    (monthStart.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  const markedDateSet = new Set(markedDates);
  const weeks = Array.from({ length: CALENDAR_WEEKS }, (_, week) => {
    const firstDateInWeek = 1 - leadingDays + week * DAYS_PER_WEEK;
    return DAY_LABELS.map(
      (_, day) => new Date(Date.UTC(year, monthIndex, firstDateInWeek + day)),
    );
  });

  return (
    <section
      aria-label="セッションカレンダー"
      className={styles.calendar_section}
    >
      <div className={styles.calendar_header}>
        <h2
          id={monthHeadingId}
          aria-live="polite"
          className={styles.calendar_heading}
        >
          {year}年{monthIndex + 1}月
        </h2>
        <IconButton
          type="button"
          variant="ghost"
          status="secondary"
          size="xs"
          aria-disabled={isNil(onPreviousMonth)}
          onClick={onPreviousMonth}
          aria-label="前の月"
        >
          <CaretLeft aria-hidden="true" />
        </IconButton>
        <IconButton
          type="button"
          variant="ghost"
          status="secondary"
          size="xs"
          aria-disabled={isNil(onNextMonth)}
          onClick={onNextMonth}
          aria-label="次の月"
        >
          <CaretRight aria-hidden="true" />
        </IconButton>
      </div>
      <Card padding="sm">
        <table
          className={styles.calendar_table}
          aria-labelledby={monthHeadingId}
        >
          <thead>
            <tr>
              {DAY_LABELS.map((label) => (
                <th key={label} scope="col" className={styles.calendar_weekday}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]?.toISOString()}>
                {week.map((date) => {
                  const dateString = date.toISOString().slice(0, 10);
                  const cellMonth = date.getUTCMonth();
                  const cellDay = date.getUTCDate();
                  const isOutside = cellMonth !== monthIndex;
                  const isToday = dateString === today;
                  const hasSession = markedDateSet.has(dateString);
                  const href = getDateHref?.(dateString);
                  const cellContent = (
                    <time
                      dateTime={dateString}
                      aria-current={isToday ? 'date' : undefined}
                      className={styles.calendar_day({
                        isOutside,
                        isToday,
                        hasSession,
                      })}
                    >
                      <span aria-hidden="true">{cellDay}</span>
                      <span className={styles.srOnly}>
                        {cellMonth + 1}月{cellDay}日
                        {isToday ? '（今日）' : null}
                        {hasSession ? ' セッションあり' : null}
                      </span>
                      {hasSession ? (
                        <span
                          aria-hidden="true"
                          className={styles.calendar_sessionDot}
                        />
                      ) : null}
                    </time>
                  );
                  return (
                    <td key={dateString}>
                      {isNil(href) ? (
                        cellContent
                      ) : (
                        <Link
                          href={href}
                          prefetch={false}
                          {...(onDateNavigate
                            ? { onNavigate: onDateNavigate }
                            : {})}
                          className={styles.calendar_dayLink}
                        >
                          {cellContent}
                        </Link>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  );
};

export type { MiniCalendarProps };
