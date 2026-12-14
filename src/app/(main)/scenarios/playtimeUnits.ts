import { isNil } from 'ramda';

const MINUTES_PER_HOUR = 60;
const SECONDS_PER_HOUR = 3600;

export const MIN_PLAYTIME_HOURS = 1;
export const MAX_PLAYTIME_HOURS = 48;

/** 保存された分を、入力欄に表示する整数の時間に換算する。 */
export const minutesToHours = (minutes: number | null | undefined) =>
  isNil(minutes) ? null : Math.round(minutes / MINUTES_PER_HOUR);

/** 入力された時間を、保存用の整数の分に換算する。 */
export const hoursToMinutes = (hours: number | null | undefined) =>
  isNil(hours) ? null : Math.round(hours * MINUTES_PER_HOUR);

/** 取り込んだ秒を整数の時間に丸め、入力範囲に収めてから分に換算する。 */
export const secondsToMinutes = (seconds: number | null | undefined) => {
  if (isNil(seconds)) return null;

  const hours = Math.round(seconds / SECONDS_PER_HOUR);
  const clampedHours = Math.max(
    MIN_PLAYTIME_HOURS,
    Math.min(MAX_PLAYTIME_HOURS, hours),
  );

  return hoursToMinutes(clampedHours);
};
