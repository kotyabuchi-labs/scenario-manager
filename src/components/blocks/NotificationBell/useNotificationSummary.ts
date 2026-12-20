import { useQuery } from '@tanstack/react-query';

import { notificationSummaryQueryOptions } from '@/app/(main)/notifications/notificationQueries';

/** ベルの要約を読む。取得に失敗したときや取得前は、未読0件・通知なしとして扱う（バッジを出さない）。 */
export const useNotificationSummary = () => {
  const { data } = useQuery(notificationSummaryQueryOptions(true));
  return {
    unreadCount: data?.unreadCount ?? 0,
    latest: data?.latest ?? [],
  };
};
