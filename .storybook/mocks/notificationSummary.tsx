import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import {
  NOTIFICATION_SUMMARY_PATH,
  notificationKeys,
} from '@/app/(main)/notifications/notificationQueries';

import type { ReactNode } from 'react';

/** ベルの要約の取得だけを差し替える。戻り値を呼ぶと元の fetch に戻す（beforeEach で返す）。 */
const replaceNotificationSummary = (respond: () => Promise<Response>) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, init) =>
    input === NOTIFICATION_SUMMARY_PATH
      ? respond()
      : originalFetch(input, init);
  return () => {
    globalThis.fetch = originalFetch;
  };
};

/** 応答を待ったままにし、Story が渡した件数と通知を保つ。Storybook には API が無いため、全 Story の既定にする。 */
export const holdNotificationSummary = () =>
  replaceNotificationSummary(() => new Promise(() => {}));

/** 取得を失敗させる。 */
export const failNotificationSummary = () =>
  replaceNotificationSummary(async () => new Response(null, { status: 503 }));

/** 描いた直後にベルの要約を取り直す。画面を移ったときの取り直しと同じ状態を作る。 */
export const RefetchNotificationSummary = ({
  children,
}: {
  children: ReactNode;
}) => {
  const queryClient = useQueryClient();
  useEffect(() => {
    void queryClient.refetchQueries({ queryKey: notificationKeys.summary });
  }, [queryClient]);
  return children;
};
