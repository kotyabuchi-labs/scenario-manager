'use client';

import { useId } from 'react';
import { CaretRight, ClockCounterClockwise } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { serializeUpcomingSearchParams } from '../../searchParams';
import { SessionGroupFilter } from './SessionGroupFilter';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { MiniCalendar } from '@/components/blocks/MiniCalendar';
import { Card } from '@/components/elements/card/card';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';
import {
  formatSessionDateLong,
  toSessionSchedule,
} from '@/lib/sessionSchedule';
import { underlineLabel } from '@/styles/interaction';

import type { NextUpcomingSession } from '../../interface';
import type { UpcomingFiltersState } from '../useUpcomingFilters';
import type { SessionGroupFilterProps } from './SessionGroupFilter';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

type SessionsSidePanelProps = {
  upcomingFilters: UpcomingFiltersState;
  counts: NonNullable<SessionGroupFilterProps['counts']>;
  nextSession: NextUpcomingSession | null | undefined;
  isNextSessionError?: boolean;
  month: string;
  today: string;
  markedDates: readonly string[];
  onPreviousMonth?: (() => void) | undefined;
  onNextMonth?: (() => void) | undefined;
  onNavigate?: (() => void) | undefined;
  variant?: 'panel' | 'sheet';
  isCalendarError?: boolean;
};

/** 表示の切り替え、履歴、直近の開催、月ごとの日程を一覧のそばに表示する。 */
export const SessionsSidePanel = ({
  upcomingFilters,
  counts,
  nextSession,
  isNextSessionError = false,
  month,
  today,
  markedDates,
  onPreviousMonth,
  onNextMonth,
  onNavigate,
  variant = 'panel',
  isCalendarError = false,
}: SessionsSidePanelProps) => {
  const titleId = useId();
  const nextTitleId = useId();
  const { params, setParams } = upcomingFilters;
  const schedule = isNil(nextSession)
    ? undefined
    : toSessionSchedule([], nextSession.startsAt)[0];
  const navigate = isNil(onNavigate) ? {} : { onNavigate };

  const content = (
    <div className={styles.stack}>
      <div className={styles.section}>
        <BrowsePanelHeader id={titleId} title="表示の切り替え" />
        <SessionGroupFilter
          counts={counts}
          group={params.group}
          onGroupChange={(group) => void setParams({ group })}
        />
      </div>

      <Link
        href="/sessions/history"
        className={styles.historyLink}
        {...navigate}
      >
        <ClockCounterClockwise size={18} aria-hidden="true" />
        <span className={underlineLabel}>過去のセッション</span>
        <CaretRight
          size={16}
          aria-hidden="true"
          className={styles.historyArrow}
        />
      </Link>

      <Card asChild padding="none" className={styles.countdownCard}>
        <section aria-labelledby={nextTitleId}>
          <h3 id={nextTitleId} className={styles.countdownTitle}>
            次の開催まで
          </h3>
          {!isNil(nextSession) && !isNil(schedule) ? (
            <>
              <p className={styles.countdown}>
                <strong className={styles.days}>
                  {(Date.parse(schedule.date) - Date.parse(nextSession.today)) /
                    MILLISECONDS_PER_DAY}
                </strong>
                <span>日</span>
              </p>
              <time dateTime={nextSession.startsAt} className={styles.date}>
                {formatSessionDateLong(schedule.date)}
                {schedule.startTime ? ` ${schedule.startTime}〜` : null}
              </time>
              <Link
                href={{
                  pathname: `/sessions/${nextSession.gameSessionId}`,
                  search: serializeUpcomingSearchParams(params),
                }}
                className={styles.sessionLink}
                data-list-return-source={
                  variant === 'panel' ? 'next-session' : undefined
                }
                {...navigate}
              >
                <span className={underlineLabel}>
                  {nextSession.sessionName}
                </span>
              </Link>
            </>
          ) : isNextSessionError ? (
            <output className={styles.notice}>
              次の開催日程を取得できませんでした
            </output>
          ) : nextSession === undefined ? (
            <SkeletonStatus
              label="次の開催日程を読み込み中"
              className={styles.countdownSkeleton}
            >
              <Skeleton
                variant="rectangle"
                width={40}
                height={40}
                withA11y={false}
              />
              <Skeleton width="70%" height={16} withA11y={false} />
              <Skeleton width="86%" height={16} withA11y={false} />
            </SkeletonStatus>
          ) : (
            <p className={styles.notice}>
              予定されているセッションはありません
            </p>
          )}
        </section>
      </Card>

      <div className={styles.section}>
        <MiniCalendar
          month={month}
          today={today}
          markedDates={markedDates}
          onPreviousMonth={onPreviousMonth}
          onNextMonth={onNextMonth}
          onDateNavigate={onNavigate}
          getDateHref={(day) => ({
            pathname: '/sessions',
            search: serializeUpcomingSearchParams({
              ...params,
              view: 'calendar',
              month: day.slice(0, 7),
              day,
            }),
          })}
        />
        {isCalendarError ? (
          <output className={styles.notice}>
            開催日程を取得できませんでした
          </output>
        ) : null}
      </div>
    </div>
  );

  return variant === 'sheet' ? (
    content
  ) : (
    <BrowsePanel layout="filter" aria-labelledby={titleId}>
      {content}
    </BrowsePanel>
  );
};

export type { SessionsSidePanelProps };
