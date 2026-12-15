import { useOptimistic, useState, useTransition } from 'react';

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '../../actions';

import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { Result } from '@/types/result';
import type { NotificationItem } from '../../interface';
import type { NotificationCategoryFilter } from '../../searchParams';

/** 既読にできなかったときに画面の上部に出す文言（read.error-message）。 */
export const READ_ERROR_MESSAGE = '通知を既読にできませんでした';

const withRead = (
  notifications: NotificationItem[],
  ids: ReadonlySet<string>,
) =>
  notifications.map((notification) =>
    ids.has(notification.notification_id)
      ? { ...notification, is_read: true }
      : notification,
  );

/**
 * 通知を既読にする操作。押した時点で既読として出し（楽観的更新）、
 * 失敗したら未読に戻して画面の上部で知らせる（read.rollback-on-failure / read.error-message）。
 * 成功した分はこの画面を開いている間、既読のまま出す。
 */
export const useNotificationRead = (notifications: NotificationItem[]) => {
  const [, startTransition] = useTransition();
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [optimistic, markOptimistic] = useOptimistic(
    withRead(notifications, readIds),
    (state, ids: ReadonlySet<string>) => withRead(state, ids),
  );
  const { addMessage } = useSystemMessageActions();

  const markRead = (ids: string[], save: () => Promise<Result<void>>) => {
    if (ids.length === 0) return;
    startTransition(async () => {
      markOptimistic(new Set(ids));
      const result = await save();
      if (!result.success) {
        addMessage('danger', READ_ERROR_MESSAGE);
        return;
      }
      setReadIds((current) => new Set([...current, ...ids]));
    });
  };

  return {
    notifications: optimistic,
    markOneRead: (notification: NotificationItem) => {
      if (notification.is_read) return;
      markRead([notification.notification_id], () =>
        markNotificationReadAction(notification.notification_id),
      );
    },
    markAllRead: (
      category: NotificationCategoryFilter,
      unread: NotificationItem[],
    ) =>
      markRead(
        unread.map(({ notification_id }) => notification_id),
        () => markAllNotificationsReadAction({ category }),
      ),
  };
};
