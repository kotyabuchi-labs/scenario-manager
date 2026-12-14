import { getTokyoDate } from '@/lib/sessionSchedule';

import type { NotificationItem } from './interface';

const GROUP_LABELS = ['今日', '昨日', '今週', 'それより前'] as const;
type NotificationGroupLabel = (typeof GROUP_LABELS)[number];

type NotificationGroup = {
  label: NotificationGroupLabel;
  items: NotificationItem[];
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
// 今日から6日前までを「今週」にする（this-week-seven-days）
const THIS_WEEK_DAYS = 7;

/** 日本時間の日付どうしが何日離れているか。 */
const daysBetween = (from: Date, to: Date) =>
  Math.round(
    (Date.parse(getTokyoDate(to)) - Date.parse(getTokyoDate(from))) /
      ONE_DAY_MS,
  );

const labelOf = (createdAt: string, now: Date): NotificationGroupLabel => {
  const days = daysBetween(new Date(createdAt), now);
  if (days <= 0) return '今日';
  if (days === 1) return '昨日';
  if (days < THIS_WEEK_DAYS) return '今週';
  return 'それより前';
};

/**
 * 通知を作られた日時の新しい順に並べ、日本時間の日付で「今日・昨日・今週・それより前」に分ける。
 * limit を渡すと、新しい順にその件数までを分ける。通知の無いまとまりは返さない。
 */
export const groupNotifications = (
  notifications: NotificationItem[],
  now: Date,
  limit?: number,
): NotificationGroup[] => {
  const sorted = [...notifications]
    .sort(
      (left, right) =>
        Date.parse(right.created_at) - Date.parse(left.created_at),
    )
    .slice(0, limit);
  return GROUP_LABELS.flatMap((label) => {
    const items = sorted.filter(
      ({ created_at }) => labelOf(created_at, now) === label,
    );
    return items.length > 0 ? [{ label, items }] : [];
  });
};

export type { NotificationGroup, NotificationGroupLabel };
