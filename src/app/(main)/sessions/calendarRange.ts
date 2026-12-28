import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';

const DAY_MS = 86_400_000;
const JST_OFFSET_MS = 9 * 3_600_000;

export const DAYS_PER_WEEK = 7;

/** カレンダーで扱う年の範囲（URL の month などの不正な値を弾く） */
const CALENDAR_MIN_YEAR = 1900;
const CALENDAR_MAX_YEAR = 2100;
const MONTHS_PER_YEAR = 12;

/** カレンダーで扱える年月か。month は 1〜12。 */
export const isCalendarMonthInRange = (year: number, month: number) =>
  Number.isInteger(year) &&
  Number.isInteger(month) &&
  year >= CALENDAR_MIN_YEAR &&
  year <= CALENDAR_MAX_YEAR &&
  month >= 1 &&
  month <= MONTHS_PER_YEAR;

/** YYYY-MM を年と月に分ける。形式や範囲が不正なら undefined。 */
export const parseCalendarMonth = (value: string | null | undefined) => {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? '');
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return isCalendarMonthInRange(year, month) ? { year, month } : undefined;
};

/** 前後の月へ移れるか（範囲の端では移れない）。 */
export const canShiftCalendarMonth = (
  year: number,
  month: number,
  delta: -1 | 1,
) => {
  const target = new Date(Date.UTC(year, month - 1 + delta, 1));
  return isCalendarMonthInRange(
    target.getUTCFullYear(),
    target.getUTCMonth() + 1,
  );
};
export const CALENDAR_CELL_COUNT = 6 * DAYS_PER_WEEK;

/** 月曜始まりの最初の週に含まれる前月の日数を返す。month は 1〜12。 */
export const getCalendarLeadingDays = (year: number, month: number) => {
  const weekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return (weekday + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
};

/** カレンダー6行のwall-clock日付境界とUTCの半開区間を作る。 */
export const getCalendarRange = (year: number, month: number) => {
  const first = Date.UTC(year, month - 1, 1);
  const start = first - getCalendarLeadingDays(year, month) * DAY_MS;
  const end = start + CALENDAR_CELL_COUNT * DAY_MS;
  return {
    wallStart: fromEpochMs(start).toISOString().slice(0, 10),
    wallEnd: fromEpochMs(end).toISOString().slice(0, 10),
    instantStart: fromEpochMs(start - JST_OFFSET_MS).toISOString(),
    instantEnd: fromEpochMs(end - JST_OFFSET_MS).toISOString(),
  };
};

/** 半開区間と重なるJST日を列挙する。終了が00:00の日を含めない。 */
export const getCalendarBlockDays = (
  startAt: string,
  endAt: string,
  rangeStart: string,
  rangeEnd: string,
): string[] => {
  const start = Math.max(
    parseTimestamp(startAt).getTime(),
    parseTimestamp(rangeStart).getTime(),
  );
  const end = Math.min(
    parseTimestamp(endAt).getTime(),
    parseTimestamp(rangeEnd).getTime(),
  );
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end)
    return [];
  const days: string[] = [];
  for (
    let day = Math.floor((start + JST_OFFSET_MS) / DAY_MS);
    day <= Math.floor((end - 1 + JST_OFFSET_MS) / DAY_MS);
    day++
  ) {
    days.push(
      fromEpochMs(day * DAY_MS)
        .toISOString()
        .slice(0, 10),
    );
  }
  return days;
};
