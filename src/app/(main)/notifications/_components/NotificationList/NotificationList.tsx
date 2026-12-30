'use client';

import { useState } from 'react';

import { SessionLoadMore } from '../../../sessions/_components/SessionLoadMore/SessionLoadMore';
import { groupNotifications } from '../../groupNotifications';
import * as styles from './styles';

import { NotificationRow } from '@/components/blocks/NotificationRow';
import {
  PlayHistoryMonth,
  PlayHistoryMonths,
} from '@/components/blocks/PlayHistoryRow';

import type { NotificationItem } from '../../interface';

type NotificationListProps = {
  notifications: NotificationItem[];
  /** 時刻とまとまり（今日・昨日・今週）の基準。サーバーで読んだ時点の「今」を渡す。 */
  now: Date;
  /** 行を押したとき。未読なら既読にする（list.open-marks-read）。 */
  onOpen: (notification: NotificationItem) => void;
  /** 一覧から外れて、閉じる動きをしている行 */
  leavingIds?: ReadonlySet<string>;
};

// 一度に出す件数（list-all-show-in-pages）。「もっと見る」を押すたびにこの件数ずつ足す
const PAGE_SIZE = 30;

/** 通知を新しい順に、日ごとのまとまりで出す。30件を超える分は「もっと見る」で出す。 */
export const NotificationList = ({
  notifications,
  now,
  onOpen,
  leavingIds,
}: NotificationListProps) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visibleGroups = groupNotifications(notifications, now, visibleCount);

  return (
    <div className={styles.notificationList}>
      {/* 日ごとのまとまりは、過去のセッションの一覧と同じ「見出し＋面の中に行」で出す */}
      <PlayHistoryMonths>
        {visibleGroups.map(({ label, items }) => (
          <PlayHistoryMonth key={label} heading={label} headingLevel="h2">
            {items.map((notification) => (
              <NotificationRow
                key={notification.notification_id}
                notification={notification}
                now={now}
                onOpen={onOpen}
                isLeaving={
                  leavingIds?.has(notification.notification_id) ?? false
                }
              />
            ))}
          </PlayHistoryMonth>
        ))}
      </PlayHistoryMonths>
      {notifications.length > visibleCount && (
        <SessionLoadMore
          onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
        />
      )}
    </div>
  );
};

export type { NotificationListProps };
