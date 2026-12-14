import { differenceInCalendarDays, isSameDay } from 'date-fns';
import { isNil } from 'ramda';

import { ParticipantTypes } from '@/db/enum';

import type { AvailabilityTimeBlockRow, ScheduleMember } from '../../interface';

type BuildDayTimelineInput = {
  date: Date;
  members: readonly ScheduleMember[];
  blocks: readonly Pick<
    AvailabilityTimeBlockRow,
    'userId' | 'startAt' | 'endAt'
  >[];
};

type MinuteRange = { start: number; end: number };

export const commonLaneName = '全員（必須）';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const WINDOW_STEP = 2 * MINUTES_PER_HOUR;
const DEFAULT_WINDOW_START = 12 * MINUTES_PER_HOUR;
const DEFAULT_WINDOW_END = MINUTES_PER_DAY + 2 * MINUTES_PER_HOUR;
const MAX_WINDOW_END = MINUTES_PER_DAY + 6 * MINUTES_PER_HOUR;

const toLocalMinutes = (time: Date, date: Date) =>
  differenceInCalendarDays(time, date) * MINUTES_PER_DAY +
  time.getHours() * MINUTES_PER_HOUR +
  time.getMinutes();

const formatTime = (minute: number) => {
  const hour = Math.floor((minute % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
  const minutes = String(minute % MINUTES_PER_HOUR).padStart(2, '0');
  const prefix = minute >= MINUTES_PER_DAY ? '翌' : '';
  return `${prefix}${hour}:${minutes}`;
};

const mergeRanges = (ranges: MinuteRange[]): MinuteRange[] => {
  const merged: MinuteRange[] = [];
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    const previous = merged.at(-1);
    if (!isNil(previous) && previous.end >= range.start) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
};

const intersectRanges = (left: MinuteRange[], right: MinuteRange[]) =>
  left.flatMap((first) =>
    right.flatMap((second) => {
      const start = Math.max(first.start, second.start);
      const end = Math.min(first.end, second.end);
      return start < end ? [{ start, end }] : [];
    }),
  );

/** 開始日ごとの時間帯を、必須参加者の共通部分と各参加者の表示位置に変換する。 */
export const buildDayTimeline = ({
  date,
  members,
  blocks,
}: BuildDayTimelineInput) => {
  const rangesByUser = new Map<ScheduleMember['userId'], MinuteRange[]>();
  for (const block of blocks) {
    const startAt = new Date(block.startAt);
    if (!isSameDay(startAt, date)) {
      continue;
    }

    const start = toLocalMinutes(startAt, date);
    const end = Math.min(
      toLocalMinutes(new Date(block.endAt), date),
      MAX_WINDOW_END,
    );
    if (start < end) {
      const ranges = rangesByUser.get(block.userId) ?? [];
      ranges.push({ start, end });
      rangesByUser.set(block.userId, ranges);
    }
  }

  let windowStart = DEFAULT_WINDOW_START;
  let windowEnd = DEFAULT_WINDOW_END;
  let commonRanges: MinuteRange[] | undefined;

  const memberRanges = members.map((member) => {
    const ranges = member.hasSubmitted
      ? mergeRanges(rangesByUser.get(member.userId) ?? [])
      : [];

    for (const range of ranges) {
      windowStart = Math.min(
        windowStart,
        Math.floor(range.start / WINDOW_STEP) * WINDOW_STEP,
      );
      windowEnd = Math.max(
        windowEnd,
        Math.ceil(range.end / WINDOW_STEP) * WINDOW_STEP,
      );
    }
    if (member.isRequired) {
      commonRanges = isNil(commonRanges)
        ? ranges
        : intersectRanges(commonRanges, ranges);
    }
    return { member, ranges };
  });

  const windowDuration = windowEnd - windowStart;
  const toBar = (range: MinuteRange, name: string) => ({
    ...range,
    left: ((range.start - windowStart) / windowDuration) * 100,
    width: ((range.end - range.start) / windowDuration) * 100,
    label: `${name} ${formatTime(range.start)}から${formatTime(range.end)}`,
  });

  const ticks = Array.from(
    { length: windowDuration / WINDOW_STEP },
    (_, index) => {
      const minute = windowStart + index * WINDOW_STEP;
      return { minute, label: formatTime(minute) };
    },
  );

  return {
    windowStart,
    windowEnd,
    ticks,
    commonBars: (commonRanges ?? []).map((range) =>
      toBar(range, commonLaneName),
    ),
    lanes: memberRanges.map(({ member, ranges }) => {
      const name = member.isRequired
        ? member.userName
        : `${member.userName} ${ParticipantTypes.SPECTATOR.shortLabel}`;
      return {
        member,
        bars: ranges.map((range) => toBar(range, name)),
      };
    }),
  };
};

export type { BuildDayTimelineInput };
