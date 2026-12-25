import { useOptimistic, useState, useTransition } from 'react';

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '../../actions';

import {
  READ_ERROR_MESSAGE,
  readOperation,
} from '@/app/(main)/notifications/messages';
import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import {
  isLoginExpired,
  type SaveFailure,
  saveFailureMessage,
} from '@/lib/saveFailureMessage';

import type { Result } from '@/types/result';
import type { NotificationItem } from '../../interface';
import type { NotificationCategory } from '../../searchParams';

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
 * 失敗したら未読に戻して画面の上部で知らせる（read.rollback-on-failure / read.failure-message / read.error-unconfirmed）。
 * ログインが切れていたら、代わりにログインの案内を開く。
 * 成功した分はこの画面を開いている間、既読のまま出す。
 */
export const useNotificationRead = (notifications: NotificationItem[]) => {
  const [, startTransition] = useTransition();
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [optimistic, markOptimistic] = useOptimistic(
    withRead(notifications, readIds),
    (state, ids: ReadonlySet<string>) => withRead(state, ids),
  );
  const { addMessage, clearOperation } = useSystemMessageActions();

  const openAuthPrompt = useAuthPrompt();

  const markRead = (
    operation: string,
    ids: string[],
    save: () => Promise<Result<void, SaveFailure>>,
  ) => {
    if (ids.length === 0) return;
    clearOperation(operation);
    startTransition(async () => {
      markOptimistic(new Set(ids));
      const result = await save();
      if (!result.success && isLoginExpired(result.error)) {
        openAuthPrompt(
          createLoginExpiredRequest(READ_ERROR_MESSAGE, { isInputKept: false }),
        );
        return;
      }
      if (!result.success) {
        addMessage(
          'danger',
          saveFailureMessage(READ_ERROR_MESSAGE, result.error),
          operation,
        );
        return;
      }
      setReadIds((current) => new Set([...current, ...ids]));
    });
  };

  return {
    notifications: optimistic,
    markOneRead: (notification: NotificationItem) => {
      if (notification.is_read) return;
      markRead(
        readOperation(notification.notification_id),
        [notification.notification_id],
        () => markNotificationReadAction(notification.notification_id),
      );
    },
    markAllRead: (category: NotificationCategory, unread: NotificationItem[]) =>
      markRead(
        readOperation(category),
        unread.map(({ notification_id }) => notification_id),
        () => markAllNotificationsReadAction({ category }),
      ),
  };
};
