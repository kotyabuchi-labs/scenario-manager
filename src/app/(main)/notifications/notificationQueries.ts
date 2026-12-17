import { queryOptions } from '@tanstack/react-query';

import type { NotificationSummary } from './interface';

export const notificationKeys = {
  /** ベルの未読の件数と新しい5件。ヘッダー（PC・スマホ）とパネルで共有する。 */
  summary: ['notifications', 'summary'] as const,
};

const fetchNotificationSummary = async (
  signal: AbortSignal,
): Promise<NotificationSummary> => {
  const response = await fetch('/api/notifications/summary', {
    signal,
    cache: 'no-store',
  });
  if (!response.ok)
    throw new Error(`通知の要約を取得できませんでした (${response.status})`);
  return response.json();
};

/** ベルの要約。未ログインでは取得しない（access.guest-no-bell）。 */
export const notificationSummaryQueryOptions = (enabled: boolean) =>
  queryOptions({
    queryKey: notificationKeys.summary,
    enabled,
    queryFn: ({ signal }) => fetchNotificationSummary(signal),
  });
