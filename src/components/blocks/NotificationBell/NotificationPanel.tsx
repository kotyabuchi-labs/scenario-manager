'use client';

import { useState } from 'react';
import { CaretRight, Checks } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';

import { NotificationRow } from '@/components/blocks/NotificationRow';
import { Button } from '@/components/elements/button/button';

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
        <Button
          type="button"
          variant="ghost"
          status="secondary"
          size="sm"
          // 通知の画面と同じく、押した直後にフォーカスを失わないよう aria-disabled にする
          aria-disabled={unreadCount === 0}
          onClick={onMarkAllRead}
        >
          <Checks size={16} aria-hidden="true" />
          すべて既読にする
        </Button>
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
