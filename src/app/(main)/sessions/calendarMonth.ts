import { isNil } from 'ramda';

import {
  DAYS_PER_WEEK,
  getCalendarBlockDays,
  getCalendarRange,
} from './calendarRange';

import { toSessionSchedule } from '@/lib/sessionSchedule';

import type { CalendarAvailabilityBlock, CalendarSession } from './interface';

type CalendarDay = {
  dateKey: string;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isPast: boolean;
};

type CalendarSessionEntry = Pick<CalendarSession, 'gameSessionId'> & {
  title: CalendarSession['sessionName'];
  timeLabel: string | null;
  /** 並べ替えに使うJSTの開始日時。時刻未定ならnull。 */
  startsAt: string | null;
};

type CalendarRange = ReturnType<typeof getCalendarRange>;

type CalendarAvailabilityEntry = Pick<
  CalendarAvailabilityBlock,
  'gameSessionId' | 'startAt' | 'endAt'
> & {
  title: CalendarAvailabilityBlock['sessionName'];
  timeLabel: string;
};

/** 月曜始まりで、当月の日を含む週を返す。month は 1〜12。 */
export const getCalendarWeeks = (
  year: number,
  month: number,
  today: string,
) => {
  const { instantStart, instantEnd } = getCalendarRange(year, month);
  const dates = getCalendarBlockDays(
    instantStart,
    instantEnd,
    instantStart,
    instantEnd,
  );
  const weeks: CalendarDay[][] = [];
  for (let offset = 0; offset < dates.length; offset += DAYS_PER_WEEK) {
    const week = dates.slice(offset, offset + DAYS_PER_WEEK).map((dateKey) => {
      const [, dateMonth, day] = dateKey.split('-');
      const isCurrentMonth = Number(dateMonth) === month;
      return {
        dateKey,
        day: Number(day),
        isCurrentMonth,
        isToday: isCurrentMonth && dateKey === today,
        isPast: isCurrentMonth && dateKey < today,
      };
    });
    if (week.some(({ isCurrentMonth }) => isCurrentMonth)) weeks.push(week);
  }
  return weeks;
};

/** 確定枠をJSTの日ごとに振り分け、開始日時順に並べる。時刻未定は末尾に置く。 */
export const getCalendarSessionEntries = (
  sessions: readonly CalendarSession[],
  { wallStart, wallEnd, instantStart, instantEnd }: CalendarRange,
) => {
  const entries = new Map<string, CalendarSessionEntry[]>();
  const addEntry = (dateKey: string, entry: CalendarSessionEntry) => {
    const dayEntries = entries.get(dateKey) ?? [];
    dayEntries.push(entry);
    entries.set(dateKey, dayEntries);
  };
  for (const session of sessions) {
    const { gameSessionId, sessionName: title, scheduleTimeBlocks } = session;
    if (scheduleTimeBlocks.length === 0) {
      const [schedule] = toSessionSchedule([], session.scheduleDate);
      if (
        !isNil(schedule) &&
        schedule.date >= wallStart &&
        schedule.date < wallEnd
      ) {
        const { date, startTime } = schedule;
        addEntry(date, {
          gameSessionId,
          title,
          timeLabel: startTime,
          startsAt: isNil(startTime) ? null : `${date}T${startTime}`,
        });
      }
      continue;
    }

    for (const block of scheduleTimeBlocks) {
      const [schedule] = toSessionSchedule([block], null);
      if (
        isNil(schedule) ||
        isNil(schedule.startTime) ||
        isNil(schedule.endTime)
      ) {
        continue;
      }
      const { date, startTime, endTime, endDate } = schedule;
      const startsAt = `${date}T${startTime}`;
      // 開始日は開始時刻、終了日は「〜終了時刻」。3日以上にまたがる間の日は時刻を出さない
      const toTimeLabel = (dateKey: string) => {
        if (dateKey === date) return startTime;
        if (dateKey === endDate) return `〜${endTime}`;
        return null;
      };
      for (const dateKey of getCalendarBlockDays(
        block.startAt,
        block.endAt,
        instantStart,
        instantEnd,
      )) {
        addEntry(dateKey, {
          gameSessionId,
          title,
          timeLabel: toTimeLabel(dateKey),
          startsAt,
        });
      }
    }
  }

  for (const dayEntries of entries.values()) {
    dayEntries.sort((left, right) => {
      if (left.startsAt === right.startsAt) return 0;
      if (isNil(left.startsAt)) return 1;
      if (isNil(right.startsAt)) return -1;
      return left.startsAt.localeCompare(right.startsAt);
    });
  }
  return entries;
};

/** 提出した枠をJSTの日ごとに分け、各日に含まれる時間帯を表示する。 */
export const getCalendarAvailabilityEntries = (
  blocks: readonly CalendarAvailabilityBlock[],
  { instantStart, instantEnd }: CalendarRange,
) => {
  const entries = new Map<string, CalendarAvailabilityEntry[]>();
  for (const block of blocks) {
    const { gameSessionId, sessionName: title, startAt, endAt } = block;
    const [schedule] = toSessionSchedule([block], null);
    if (
      isNil(schedule) ||
      isNil(schedule.startTime) ||
      isNil(schedule.endTime)
    ) {
      continue;
    }

    const { date, startTime, endTime, endDate } = schedule;
    for (const dateKey of getCalendarBlockDays(
      startAt,
      endAt,
      instantStart,
      instantEnd,
    )) {
      const start = dateKey === date ? startTime : '00:00';
      const end = dateKey === (endDate ?? date) ? endTime : '24:00';
      const dayEntries = entries.get(dateKey) ?? [];
      dayEntries.push({
        gameSessionId,
        title,
        startAt,
        endAt,
        timeLabel: `${start}〜${end}`,
      });
      entries.set(dateKey, dayEntries);
    }
  }
  return entries;
};

/** 本体と同じ振り分けで、ミニカレンダーに印を付けるJST日を返す。 */
export const getCalendarMarkedDates = (
  sessions: readonly CalendarSession[],
  range: CalendarRange,
) => [...getCalendarSessionEntries(sessions, range).keys()].sort();

/** 当月に日程があるセッションを、月内で最初の日に1件ずつ並べる。 */
export const getCalendarMonthSessions = (
  sessions: readonly CalendarSession[],
  sessionEntries: ReadonlyMap<string, readonly CalendarSessionEntry[]>,
  monthKey: string,
) => {
  const remainingSessions = new Map(
    sessions.map((session) => [session.gameSessionId, session]),
  );
  const monthSessions: { session: CalendarSession; date: string }[] = [];
  const dates = [...sessionEntries.keys()].sort();

  for (const date of dates) {
    if (!date.startsWith(monthKey)) continue;
    for (const { gameSessionId } of sessionEntries.get(date) ?? []) {
      const session = remainingSessions.get(gameSessionId);
      if (isNil(session)) continue;
      monthSessions.push({ session, date });
      remainingSessions.delete(gameSessionId);
    }
  }
  return monthSessions;
};

export type { CalendarAvailabilityEntry, CalendarDay, CalendarSessionEntry };
