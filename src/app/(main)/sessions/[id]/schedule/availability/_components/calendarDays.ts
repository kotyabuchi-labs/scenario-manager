import { differenceInCalendarDays, format } from 'date-fns';

import { sortTimeBlocksByStart } from '@/lib/availability/timeBlockUtils';
import { parseTimestamp } from '@/lib/dateTime';
import { jst } from '@/lib/jst';

import type { ScheduleCalendarDay } from '@/components/blocks/ScheduleCalendar';
import type {
  AvailabilityTimeBlockInput,
  AvailabilityTimeBlockRow,
  AvailabilityWorkspaceData,
} from '../interface';

type CalendarDays = Record<string, ScheduleCalendarDay>;
type UserTimeBlock = Pick<AvailabilityTimeBlockRow, 'userId' | 'startAt'>;

export const calendarLegendItems = {
  submit: {
    0: { level: 0, label: '自分の参加可能時間' },
    1: { level: 1, label: '他1人が参加可能' },
    2: { level: 2, label: '他2人以上が参加可能' },
  },
  confirm: {
    1: { level: 1, label: '1人以上' },
    2: { level: 2, label: '半数以上' },
    3: { level: 3, label: '全員' },
  },
} as const;

const formatDateKey = (date: Date) => format(date, 'yyyy-MM-dd', jst);

const groupTimeBlockLines = (blocks: AvailabilityTimeBlockInput[]) => {
  const linesByDate = new Map<string, string[]>();

  for (const block of sortTimeBlocksByStart(blocks)) {
    const start = parseTimestamp(block.startAt);
    const end = parseTimestamp(block.endAt);
    const dateKey = formatDateKey(start);
    const dayDifference = differenceInCalendarDays(end, start, jst);
    let endLabel = format(end, 'H:mm', jst);
    if (dayDifference === 1) {
      endLabel = `翌${endLabel}`;
    } else if (dayDifference > 1) {
      endLabel = format(end, 'M/d H:mm', jst);
    }
    const lines = linesByDate.get(dateKey) ?? [];
    lines.push(`${format(start, 'H:mm', jst)}〜${endLabel}`);
    linesByDate.set(dateKey, lines);
  }

  return linesByDate;
};

const groupAvailableUsers = (blocks: UserTimeBlock[]) => {
  const usersByDate = new Map<string, Set<UserTimeBlock['userId']>>();
  for (const { userId, startAt } of blocks) {
    const dateKey = formatDateKey(parseTimestamp(startAt));
    const userIds =
      usersByDate.get(dateKey) ?? new Set<UserTimeBlock['userId']>();
    userIds.add(userId);
    usersByDate.set(dateKey, userIds);
  }
  return usersByDate;
};

const getSubmitLevel = (myBlockCount: number, otherCount: number) => {
  if (myBlockCount > 0) return 0;
  return otherCount >= 2 ? 2 : 1;
};

/** 自分の時間帯を表示し、他の人は日ごとに人数を数える。 */
export const buildSubmitCalendarDays = (
  myTimeBlocks: AvailabilityTimeBlockInput[],
  otherTimeBlocks: UserTimeBlock[],
): CalendarDays => {
  const linesByDate = groupTimeBlockLines(myTimeBlocks);
  const othersByDate = groupAvailableUsers(otherTimeBlocks);
  const dateKeys = new Set([...linesByDate.keys(), ...othersByDate.keys()]);
  const days: CalendarDays = {};

  for (const dateKey of dateKeys) {
    const lines = linesByDate.get(dateKey) ?? [];
    const otherCount = othersByDate.get(dateKey)?.size ?? 0;
    const caption = otherCount > 0 ? `他${otherCount}人が参加可能` : '';
    const level = getSubmitLevel(lines.length, otherCount);
    const myScheduleLabel = `あなたのスケジュール${lines.length}件`;
    days[dateKey] = {
      level,
      ...(lines.length > 0 ? { lines } : {}),
      ...(caption ? { caption } : {}),
      label: [myScheduleLabel, lines.join('、'), caption]
        .filter(Boolean)
        .join(' '),
    };
  }
  return days;
};

const getConfirmLevel = (count: number, requiredCount: number) => {
  if (count === 0) return 0;
  if (count === requiredCount) return 3;
  return count * 2 >= requiredCount ? 2 : 1;
};

/** 日ごとに参加可能な必須参加者の割合を出し、選択中の日程を表示する。 */
export const buildConfirmCalendarDays = (
  {
    members,
    myAvailabilityTimeBlocks,
    otherUserAvailabilityTimeBlocks,
  }: Pick<
    AvailabilityWorkspaceData,
    'members' | 'myAvailabilityTimeBlocks' | 'otherUserAvailabilityTimeBlocks'
  >,
  selectedTimeBlocks: AvailabilityTimeBlockInput[],
): CalendarDays => {
  const requiredUserIds = new Set(
    members
      .filter((member) => member.isRequired)
      .map((member) => member.userId),
  );
  const usersByDate = groupAvailableUsers(
    [...myAvailabilityTimeBlocks, ...otherUserAvailabilityTimeBlocks].filter(
      ({ userId }) => requiredUserIds.has(userId),
    ),
  );
  const linesByDate = groupTimeBlockLines(selectedTimeBlocks);
  const dateKeys = new Set([...usersByDate.keys(), ...linesByDate.keys()]);
  const days: CalendarDays = {};
  const requiredCount = requiredUserIds.size;

  for (const dateKey of dateKeys) {
    const count = usersByDate.get(dateKey)?.size ?? 0;
    const lines = linesByDate.get(dateKey) ?? [];
    const level = getConfirmLevel(count, requiredCount);
    const coverageLabel =
      level === 0
        ? `必須参加者${requiredCount}人中、参加可能な人は0人`
        : `${calendarLegendItems.confirm[level].label} 必須参加者${count}/${requiredCount}人が参加可能`;
    const selectedLabel =
      lines.length > 0 ? ` 選択中の日程 ${lines.join('、')}` : '';
    days[dateKey] = {
      level,
      ...(count > 0 ? { caption: `${count}/${requiredCount}` } : {}),
      ...(lines.length > 0 ? { lines } : {}),
      label: coverageLabel + selectedLabel,
    };
  }
  return days;
};
