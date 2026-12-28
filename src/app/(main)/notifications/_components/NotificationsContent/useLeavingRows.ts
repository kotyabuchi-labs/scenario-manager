import { useEffect, useState } from 'react';

import type { NotificationItem } from '../../interface';

/** 消える動きの長さ。NotificationRow の notificationRow_item の animationDuration（slow）とそろえる。 */
const LEAVE_DURATION_MS = 300;

const idOf = ({ notification_id }: NotificationItem) => notification_id;

/**
 * 既読にして一覧から外れた行を、閉じる動きが終わるまで残す（list.leave-by-closing）。
 * 絞り込みを変えたとき（filterKey が変わったとき）は、動きを付けずに入れ替える。
 */
export const useLeavingRows = (
  shown: NotificationItem[],
  filterKey: string,
) => {
  const shownKey = shown.map(idOf).join(' ');
  const [previous, setPrevious] = useState({ filterKey, shownKey, shown });
  const [leaving, setLeaving] = useState<NotificationItem[]>([]);

  if (previous.filterKey !== filterKey || previous.shownKey !== shownKey) {
    setPrevious({ filterKey, shownKey, shown });
    const shownIds = new Set(shown.map(idOf));
    setLeaving(
      previous.filterKey === filterKey
        ? [...leaving, ...previous.shown].filter(
            (item) => !shownIds.has(idOf(item)),
          )
        : [],
    );
  }

  useEffect(() => {
    if (leaving.length === 0) return;
    const timer = setTimeout(() => setLeaving([]), LEAVE_DURATION_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  return {
    rows: [...shown, ...leaving],
    leavingIds: new Set(leaving.map(idOf)),
  };
};
