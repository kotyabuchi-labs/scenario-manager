import { formatMonthDayJst } from '@/lib/formatters';
import { getTokyoDate } from '@/lib/sessionSchedule';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const jstTimeFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * 通知の時刻を、日本時間の今日なら「10:24」、昨日なら「昨日 21:40」、それより前なら「11月30日」にする。
 * 日本時間に夏時間は無いので、昨日は「今」の24時間前の日付で決める。
 */
export const formatNotificationTime = (
  createdAt: string,
  now: Date,
): string => {
  const created = new Date(createdAt);
  const createdDate = getTokyoDate(created);
  const time = jstTimeFormatter.format(created);
  if (createdDate === getTokyoDate(now)) return time;
  if (createdDate === getTokyoDate(new Date(now.getTime() - ONE_DAY_MS))) {
    return `昨日 ${time}`;
  }
  return formatMonthDayJst(createdAt);
};
