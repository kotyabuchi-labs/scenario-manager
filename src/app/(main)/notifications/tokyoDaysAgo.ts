import { getTokyoDate } from '@/lib/sessionSchedule';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * createdAt が、日本時間の暦の上で now の何日前か（今日なら 0、昨日なら 1）。
 * 日本時間に夏時間は無いので、日付の差は24時間で割り切れる。
 */
export const tokyoDaysAgo = (createdAt: string, now: Date): number =>
  Math.round(
    (Date.parse(getTokyoDate(now)) -
      Date.parse(getTokyoDate(new Date(createdAt)))) /
      ONE_DAY_MS,
  );
