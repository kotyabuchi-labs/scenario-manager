import { isNil } from 'ramda';

import { SchedulePhases } from '@/db/enum';

import type { GameScheduleTimeBlockRow } from '@/db/helpers';
import type { Database } from '@/db/types';

type Block = GameScheduleTimeBlockRow;
type GameSession = Database['public']['Tables']['game_sessions']['Row'];
type SummaryDate = GameSession['schedule_date'];
type SchedulePhase = GameSession['schedule_phase'];

type SessionScheduleRow = {
  date: string;
  startTime: string | null;
  endTime: string | null;
  endDate: string | null;
};

const jstFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const getTokyoDateTime = (instant: Date) => {
  const parts = Object.fromEntries(
    jstFormatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
};

/** 日本時間の日付を YYYY-MM-DD で返す。 */
export const getTokyoDate = (now = new Date()) => getTokyoDateTime(now).date;

/** 日本時間の日付（YYYY-MM-DD）が始まる瞬間を、DB の日時と比べられる ISO 形式で返す。 */
export const getTokyoDayStart = (date: string) =>
  new Date(`${date}T00:00:00+09:00`).toISOString();

const parseDate = (date: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    return null;
  }
  return parsed;
};

const parseWallClock = (
  value: string,
): { date: string; time: string } | null => {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::([0-5]\d)(?:\.\d+)?)?$/.exec(
      value,
    );
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const date = `${year}-${month}-${day}`;
  if (isNil(parseDate(date)) || Number(hour) > 23 || Number(minute) > 59) {
    return null;
  }
  return { date, time: `${hour}:${minute}` };
};

const parseInstant = (value: string): { date: string; time: string } | null => {
  const match = /^(.*?)(Z|[+-]\d{2}:?\d{2})$/i.exec(value);
  if (!match || !parseWallClock(match[1] ?? '')) return null;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  return getTokyoDateTime(instant);
};

/**
 * 開催日として出してよい確定ブロックを返す。
 * 調整中のセッションに残っているブロックは、再調整のときに残した「実際に遊んだ日」なので、開催日には使わない。
 */
export const getConfirmedTimeBlocks = <T>(
  schedulePhase: SchedulePhase | null,
  blocks: T[],
): T[] => (schedulePhase === SchedulePhases.ADJUSTING.value ? [] : blocks);

/**
 * 日程を決めたときに選んだ、これから開く日程のブロックを返す。
 * 再調整のときに残した「実際に遊んだ日」は、決め直した時点で始まっているので除く。すべて始まっていれば、そのまま返す。
 */
export const getNewlyConfirmedTimeBlocks = <T extends Pick<Block, 'startAt'>>(
  blocks: T[],
  confirmedAt: string,
): T[] => {
  const confirmedTime = Date.parse(withUtcOffsetFallback(confirmedAt));
  const newlyConfirmed = blocks.filter(
    ({ startAt }) => Date.parse(startAt) > confirmedTime,
  );
  return newlyConfirmed.length > 0 ? newlyConfirmed : blocks;
};

/**
 * 日時の文字列の末尾に、UTC との時差（Z や +09:00）が付いているかを返す。
 * E2E の台帳の抽出器が追える書き方にするため、正規表現の test ではなく match を使う。
 */
export const hasUtcOffset = (timestamp: string) =>
  !isNil(timestamp.match(/(?:Z|[+-]\d{2}:?\d{2})$/i));

/** 時差の無い DB の日時は UTC として扱う。 */
export const withUtcOffsetFallback = (timestamp: string) =>
  hasUtcOffset(timestamp) ? timestamp : `${timestamp}Z`;

/**
 * RLSで読める確定ブロックを優先し、読めない場合は日程の要約を使う。
 * 要約の時差の無い日時は UTC として日本時間に直す。日付だけの要約は、時刻未定としてその日付のまま返す。
 */
export const toSessionSchedule = (
  blocks: Pick<Block, 'startAt' | 'endAt'>[],
  summary: SummaryDate,
): SessionScheduleRow[] => {
  const rows = blocks.flatMap(({ startAt, endAt }) => {
    const start = parseInstant(startAt);
    const end = parseInstant(endAt);
    if (!start || !end) return [];
    return [
      {
        date: start.date,
        startTime: start.time,
        endTime: end.time,
        endDate: end.date === start.date ? null : end.date,
      },
    ];
  });
  if (rows.length > 0) return rows;
  if (isNil(summary)) return [];
  const start = parseInstant(withUtcOffsetFallback(summary));
  if (isNil(start) && !isNil(parseDate(summary))) {
    return [{ date: summary, startTime: null, endTime: null, endDate: null }];
  }
  return start
    ? [
        {
          date: start.date,
          startTime: start.time,
          endTime: null,
          endDate: null,
        },
      ]
    : [];
};

/** 同じJST日付では開始時刻順に並べ、時刻未定を最後に置く。 */
export const compareSessionSchedules = (
  left: SessionScheduleRow,
  right: SessionScheduleRow,
) => {
  const byDate = left.date.localeCompare(right.date);
  if (byDate || left.startTime === right.startTime) return byDate;
  if (isNil(left.startTime)) return 1;
  if (isNil(right.startTime)) return -1;
  return left.startTime.localeCompare(right.startTime);
};

/** 確定枠（なければ日程の要約）から、いちばん早い日程を選ぶ。 */
export const getFirstSessionSchedule = (
  blocks: Pick<Block, 'startAt' | 'endAt'>[],
  scheduleDate: SummaryDate,
): SessionScheduleRow | null => {
  const [schedule] = toSessionSchedule(blocks, scheduleDate).sort(
    compareSessionSchedules,
  );
  return schedule ?? null;
};

/** JSTの今日以降で最初の確定日程を選ぶ。RLSで確定枠を読めない閲覧者には日程の要約を使う。 */
export const getUpcomingSessionSchedule = (
  scheduleDate: SummaryDate,
  blocks: Pick<Block, 'startAt' | 'endAt'>[],
  today: string,
) => {
  if (blocks.length > 0) {
    return (
      toSessionSchedule(blocks, null)
        .filter(({ date }) => date >= today)
        .sort(compareSessionSchedules)[0] ?? null
    );
  }
  const [schedule] = toSessionSchedule([], scheduleDate);
  if (isNil(schedule) || schedule.date < today) return null;
  return schedule;
};

const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

/** JSTの日付を表示用の月・日・曜日に分ける。 */
export const getSessionDateParts = (date: string) => {
  const parsed = parseDate(date);
  if (isNil(parsed)) return null;
  return {
    month: parsed.getUTCMonth() + 1,
    day: parsed.getUTCDate(),
    weekday: weekdays[parsed.getUTCDay()],
  };
};

export const formatSessionDate = (date: string): string => {
  const parts = getSessionDateParts(date);
  if (isNil(parts)) return date;
  return `${parts.month}/${parts.day}(${parts.weekday})`;
};

/** JSTの日付を「12月7日（土）」形式にする。 */
export const formatSessionDateLong = (date: string): string => {
  const parts = getSessionDateParts(date);
  if (isNil(parts)) return date;
  return `${parts.month}月${parts.day}日（${parts.weekday}）`;
};

export const formatSessionTime = ({
  startTime,
  endTime,
  endDate,
}: SessionScheduleRow): string => {
  if (!startTime && !endTime) return '';
  return `${startTime ?? ''}〜${endDate ? `${formatSessionDate(endDate)} ` : ''}${endTime ?? ''}`;
};

/** 日程を「12月7日（土）19:00〜22:00」形式にする。 */
export const formatSessionSchedule = (schedule: SessionScheduleRow): string =>
  `${formatSessionDateLong(schedule.date)}${formatSessionTime(schedule)}`;

export type { SessionScheduleRow };
