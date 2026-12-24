import { differenceInMinutes, isSameDay, startOfDay } from 'date-fns';
import { isNil } from 'ramda';

import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';
import { jst } from '@/lib/jst';

import type {
  AvailabilityTimeBlockRow,
  ScheduleMember,
  WithdrawnMember,
} from '../../interface';

type BuildDayTimelineInput = {
  date: Date;
  members: readonly ScheduleMember[];
  blocks: readonly Pick<
    AvailabilityTimeBlockRow,
    'userId' | 'startAt' | 'endAt'
  >[];
  withdrawnMembers: readonly WithdrawnMember[];
};

type MinuteRange = { start: number; end: number };

export const commonLaneName = '全員（必須）';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const WINDOW_STEP = 2 * MINUTES_PER_HOUR;
const DEFAULT_WINDOW_START = 12 * MINUTES_PER_HOUR;
const DEFAULT_WINDOW_END = MINUTES_PER_DAY + 2 * MINUTES_PER_HOUR;
const MAX_WINDOW_END = MINUTES_PER_DAY + 6 * MINUTES_PER_HOUR;

/** 選んだ日の日本時間の 0:00 からの分数。翌日以降は 24 時間を超える値になる。 */
const toMinutesOfDay = (time: string, date: Date) =>
  differenceInMinutes(time, startOfDay(date, jst));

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
  withdrawnMembers,
}: BuildDayTimelineInput) => {
  const rangesByUser = new Map<ScheduleMember['userId'], MinuteRange[]>();
  for (const block of [
    ...blocks,
    ...withdrawnMembers.flatMap(({ timeBlocks }) => timeBlocks),
  ]) {
    if (!isSameDay(block.startAt, date, jst)) {
      continue;
    }

    const start = toMinutesOfDay(block.startAt, date);
    const end = Math.min(toMinutesOfDay(block.endAt, date), MAX_WINDOW_END);
    if (start < end) {
      const ranges = rangesByUser.get(block.userId) ?? [];
      ranges.push({ start, end });
      rangesByUser.set(block.userId, ranges);
    }
  }

  let windowStart = DEFAULT_WINDOW_START;
  let windowEnd = DEFAULT_WINDOW_END;
  let commonRanges: MinuteRange[] | undefined;

  /** その人の時間帯をまとめ、すべて収まるように表示の範囲を広げる。 */
  const takeRanges = (userId: ScheduleMember['userId']): MinuteRange[] => {
    const ranges = mergeRanges(rangesByUser.get(userId) ?? []);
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
    return ranges;
  };

  const memberRanges = members.map((member) => {
    const ranges = member.hasSubmitted ? takeRanges(member.userId) : [];
    if (member.isRequired) {
      commonRanges = isNil(commonRanges)
        ? ranges
        : intersectRanges(commonRanges, ranges);
    }
    return { member, ranges };
  });

  const withdrawnRanges = withdrawnMembers.map((member) => ({
    member,
    ranges: takeRanges(member.userId),
  }));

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
    withdrawnLanes: withdrawnRanges.map(({ member, ranges }) => ({
      member,
      bars: ranges.map((range) =>
        toBar(
          range,
          `${member.userName} ${ParticipantStatuses.WITHDRAWN.label}`,
        ),
      ),
    })),
  };
};

export type { BuildDayTimelineInput };
