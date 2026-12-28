import { tokyoDaysAgo } from './tokyoDaysAgo';

import { parseTimestamp } from '@/lib/dateTime';
import { formatMonthDayJst } from '@/lib/formatters';

const jstTimeFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * 通知の時刻を、日本時間の今日なら「10:24」、昨日なら「昨日 21:40」、それより前なら「11月30日」にする。
 */
export const formatNotificationTime = (
  createdAt: string,
  now: Date,
): string => {
  const time = jstTimeFormatter.format(parseTimestamp(createdAt));
  const days = tokyoDaysAgo(createdAt, now);
  if (days === 0) return time;
  if (days === 1) return `昨日 ${time}`;
  return formatMonthDayJst(createdAt);
};
