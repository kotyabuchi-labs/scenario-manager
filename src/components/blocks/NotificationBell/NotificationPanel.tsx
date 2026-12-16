'use client';

import { useState } from 'react';
import { CaretRight } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';

import { MarkAllReadButton } from '@/components/blocks/MarkAllReadButton';
import { NotificationRow } from '@/components/blocks/NotificationRow';

import type { NotificationItem } from '@/app/(main)/notifications/interface';

type NotificationPanelProps = {
  unreadCount: number;
  latest: NotificationItem[];
  onMarkAllRead: () => void;
  /** 行を押したとき。未読なら既読にし、パネルを閉じる */
  onOpenRow: (notification: NotificationItem) => void;
  /** 「すべての通知を見る」を押したとき。パネルを閉じる */
  onShowAll: () => void;
};

/** ベルを押すと開くパネルの中身。新しい通知を5件まで並べる。 */
export const NotificationPanel = ({
  unreadCount,
  latest,
  onMarkAllRead,
  onOpenRow,
  onShowAll,
}: NotificationPanelProps) => {
  // 時刻の表示の基準。パネルは開くたびに描き直すので、開いた時点に固定する
  const [now] = useState(() => new Date());

  return (
    <>
      <div className={styles.panel_header}>
        <p className={styles.panel_title}>
          通知{' '}
          <span className={styles.panel_unreadCount}>未読 {unreadCount}件</span>
        </p>
        <MarkAllReadButton
          hasUnread={unreadCount > 0}
          onClick={onMarkAllRead}
        />
      </div>
      {latest.length > 0 ? (
        <ul className={styles.panel_list}>
          {latest.map((notification) => (
            <NotificationRow
              key={notification.notification_id}
              notification={notification}
              now={now}
              onOpen={onOpenRow}
              density="compact"
            />
          ))}
        </ul>
      ) : (
        <p className={styles.panel_empty}>新しい通知はありません</p>
      )}
      <Link
        href="/notifications"
        className={styles.panel_showAll}
        onClick={onShowAll}
      >
        すべての通知を見る
        <CaretRight size={16} aria-hidden="true" />
      </Link>
    </>
  );
};
