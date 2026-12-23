import { useQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { notificationSummaryQueryOptions } from '@/app/(main)/notifications/notificationQueries';

/** 通知を確認できていない状態。initial は1度も取得できていない、refresh は前に取得した分が残っている。 */
export type SummaryFailure = 'initial' | 'refresh';

/** ベルの要約を読む。取得前は、未読0件・通知なしとして扱う（バッジを出さない）。 */
export const useNotificationSummary = () => {
  const { data, isError, errorUpdateCount, isFetching, refetch } = useQuery(
    notificationSummaryQueryOptions(true),
  );
  // データが無いまま取り直すと isError は false に戻るので、失敗した回数で見分ける
  const hasFailedInitially = isNil(data) && errorUpdateCount > 0;
  const hasFailedToRefresh = !isNil(data) && isError;
  const failure: SummaryFailure | null = hasFailedInitially
    ? 'initial'
    : hasFailedToRefresh
      ? 'refresh'
      : null;

  return {
    unreadCount: data?.unreadCount ?? 0,
    latest: data?.latest ?? [],
    failure,
    isRetrying: isFetching,
    /** 取り直し、取得できたかを返す。 */
    retry: async () => (await refetch()).isSuccess,
  };
};
