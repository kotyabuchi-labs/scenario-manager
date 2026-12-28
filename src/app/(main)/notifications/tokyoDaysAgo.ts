import { countCalendarDays, parseTimestamp } from '@/lib/dateTime';
import { getTokyoDate } from '@/lib/sessionSchedule';

/**
 * createdAt が、日本時間の暦の上で now の何日前か（今日なら 0、昨日なら 1）。
 */
export const tokyoDaysAgo = (createdAt: string, now: Date): number =>
  countCalendarDays(getTokyoDate(parseTimestamp(createdAt)), getTokyoDate(now));
