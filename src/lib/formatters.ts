import { isNil } from 'ramda';

import { parseTimestamp } from './dateTime';

/**
 * 分を時間表示にフォーマット
 * @example formatMinutesToHours(90) // "1時間30分"
 * @example formatMinutesToHours(120) // "2時間"
 */
export const formatMinutesToHours = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) return `${hours}時間`;
  return `${hours}時間${mins}分`;
};

/** 分を時間に切り上げる（端数は1時間に繰り上げ） */
const ceilToHours = (minutes: number): number => Math.ceil(minutes / 60);

/**
 * プレイ時間を表示用にフォーマット（時間単位に切り上げ、単位は末尾のみ）
 * @example formatPlaytime(300, 360) // "5〜6時間"
 * @example formatPlaytime(300, 300) // "5時間"
 * @example formatPlaytime(180, null) // "3時間〜"
 * @example formatPlaytime(null, 420) // "〜7時間"
 * @example formatPlaytime(null, null) // "-"
 */
export const formatPlaytime = (
  minMinutes?: number | null,
  maxMinutes?: number | null,
): string => {
  if (isNil(minMinutes) && isNil(maxMinutes)) return '-';
  if (isNil(minMinutes) && !isNil(maxMinutes))
    return `〜${ceilToHours(maxMinutes)}時間`;
  if (!isNil(minMinutes) && isNil(maxMinutes))
    return `${ceilToHours(minMinutes)}時間〜`;
  if (!isNil(minMinutes) && !isNil(maxMinutes)) {
    const lo = ceilToHours(minMinutes);
    const hi = ceilToHours(maxMinutes);
    if (lo === hi) return `${lo}時間`;
    return `${lo}〜${hi}時間`;
  }
  return '-';
};

/**
 * プレイ人数を表示用にフォーマット
 * @example formatPlayerCount(3, 5) // "3〜5人"
 * @example formatPlayerCount(4, 4) // "4人"
 */
export const formatPlayerCount = (
  min?: number | null,
  max?: number | null,
): string => {
  if (isNil(min) && isNil(max)) return '-';
  if (isNil(min)) return `〜${max}人`;
  if (isNil(max)) return `${min}人〜`;
  if (min === max) return `${min}人`;
  return `${min}〜${max}人`;
};

/**
 * ISO日付文字列を相対時間表示にフォーマット（サーバーサイド専用）
 * UTCベースで計算（Supabaseのタイムスタンプは ISO 8601/UTC）
 */
export const formatRelativeTime = (isoDateString: string): string => {
  const now = Date.now();
  const target = parseTimestamp(isoDateString).getTime();
  const diffMs = now - target;

  if (diffMs < 0) return 'たった今';

  const seconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);

  if (minutes < 1) return 'たった今';
  if (hours < 1) return `${minutes}分前`;
  if (hours < 24) return `${hours}時間前`;
  if (days === 1) return '昨日';
  if (days < 7) return `${days}日前`;
  if (days < 30) return `${weeks}週間前`;
  if (months < 12) return `${months}ヶ月前`;
  return parseTimestamp(isoDateString).toLocaleDateString('ja-JP', {
    timeZone: 'Asia/Tokyo',
  });
};

const jstDateFormatter = new Intl.DateTimeFormat('ja-JP', {
  dateStyle: 'long',
  timeZone: 'Asia/Tokyo',
});

/** ISO 日時を日本標準時の年月日表示に整形する。 */
export const formatDateJst = (isoDateString: string): string => {
  return jstDateFormatter.format(parseTimestamp(isoDateString));
};

const jstYearFormatter = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  timeZone: 'Asia/Tokyo',
});

const jstYearMonthFormatter = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: 'long',
  timeZone: 'Asia/Tokyo',
});

/** ISO 日時を日本標準時の年月表示に整形する。 */
export const formatYearMonthJst = (isoDateString: string): string =>
  jstYearMonthFormatter.format(parseTimestamp(isoDateString));

const jstMonthDayFormatter = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Tokyo',
});

/** ISO 日時を日本標準時の月日表示に整形する。 */
export const formatMonthDayJst = (isoDateString: string): string =>
  jstMonthDayFormatter.format(parseTimestamp(isoDateString));

const jstMonthDayTimeFormatter = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Tokyo',
});

/** ISO 日時を日本標準時の「12/20 14:03」の形に整形する。 */
export const formatMonthDayTimeJst = (isoDateString: string): string =>
  jstMonthDayTimeFormatter.format(parseTimestamp(isoDateString));

const jstDateTimeFormatter = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Tokyo',
});

/** ISO 日時を日本標準時の「2026年12月31日 10:02」の形に整形する。 */
export const formatDateTimeJst = (isoDateString: string): string =>
  jstDateTimeFormatter.format(parseTimestamp(isoDateString));

/** 日本標準時の当年だけ年を省略して表示する。 */
export const formatCompactDateJst = (isoDateString: string): string => {
  const date = parseTimestamp(isoDateString);
  const isCurrentYear =
    jstYearFormatter.format(date) === jstYearFormatter.format(new Date());

  return isCurrentYear
    ? jstMonthDayFormatter.format(date)
    : jstDateFormatter.format(date);
};
