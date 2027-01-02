import { useTransition } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isNil } from 'ramda';

import {
  READ_ERROR_MESSAGE,
  READ_UNCONFIRMED_MESSAGE,
  readOperation,
} from '@/app/(main)/notifications/messages';
import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';
import {
  createLoginExpiredRequest,
  useAuthPrompt,
} from '@/components/blocks/AuthPrompt';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { api } from '@/lib/api/client';
import { save } from '@/lib/api/save';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import {
  isLoginExpired,
  type SaveFailure,
  saveFailureMessage,
} from '@/lib/saveFailureMessage';

import type {
  NotificationItem,
  NotificationSummary,
} from '@/app/(main)/notifications/interface';
import type { Result } from '@/types/result';

/**
 * ベルの要約を先に既読へ書き換え、保存に失敗したら元に戻して画面の上部で知らせる。ログインが切れていたら、ログインの案内を開く。
 * パネルの「すべて既読にする」はすべての種類の通知を既読にする。
 * 要約は PC とスマホのヘッダーが同じ query のキャッシュを共有するので、useOptimistic ではなく
 * キャッシュを書き換える（TanStack Query の楽観的更新）。
 */
export const useSummaryRead = () => {
  const queryClient = useQueryClient();
  const [, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();

  const openAuthPrompt = useAuthPrompt();

  const markRead = (
    operation: string,
    toRead: (summary: NotificationSummary) => NotificationSummary,
    send: () => Promise<Result<void, SaveFailure>>,
  ) => {
    const previous = queryClient.getQueryData<NotificationSummary>(
      notificationKeys.summary,
    );
    if (isNil(previous)) return;
    const next = toRead(previous);
    // 既読にするものが無い（すべて既読・押せない状態のボタン）ときは保存しない
    if (next.unreadCount === previous.unreadCount) return;
    // 取得中の値で書き換えを上書きしないよう、先に取得を止める
    void queryClient.cancelQueries({ queryKey: notificationKeys.summary });
    queryClient.setQueryData(notificationKeys.summary, next);
    clearOperation(operation);
    startTransition(async () => {
      const result = await confirmRepeatableSave(send);
      if (!result?.success) {
        queryClient.setQueryData(notificationKeys.summary, previous);
        if (isNil(result))
          addMessage('danger', READ_UNCONFIRMED_MESSAGE, operation);
        else if (isLoginExpired(result.error))
          openAuthPrompt(
            createLoginExpiredRequest(READ_ERROR_MESSAGE, {
              isInputKept: false,
            }),
          );
        else
          addMessage(
            'danger',
            saveFailureMessage(READ_ERROR_MESSAGE, result.error),
            operation,
          );
      }
      // 保存の前に始まった取り直し（画面の移動など）が古い未読を書き戻すので、取り直す。
      // 書き換えは「確認できていない」状態も消すので、保存に失敗したときも確かめ直す
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.summary,
      });
    });
  };

  return {
    markAllRead: () =>
      markRead(
        readOperation('all'),
        ({ latest }) => ({
          unreadCount: 0,
          latest: latest.map((n) => ({ ...n, is_read: true })),
        }),
        () =>
          save(api.notifications.read.$put({ json: { category: 'all' } }), {
            refetch: 'none',
          }),
      ),
    markOneRead: (notification: NotificationItem) => {
      if (notification.is_read) return;
      markRead(
        readOperation(notification.notification_id),
        ({ unreadCount, latest }) => ({
          unreadCount: Math.max(unreadCount - 1, 0),
          latest: latest.map((n) =>
            n.notification_id === notification.notification_id
              ? { ...n, is_read: true }
              : n,
          ),
        }),
        () =>
          save(
            api.notifications[':notificationId'].read.$put({
              param: { notificationId: notification.notification_id },
            }),
            { refetch: 'none' },
          ),
      );
    },
  };
};
