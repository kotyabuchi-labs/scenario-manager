import { queryOptions } from '@tanstack/react-query';

import type { NotificationSummary } from './interface';

export const notificationKeys = {
  /** ベルの未読の件数と新しい5件。ヘッダー（PC・スマホ）とパネルで共有する。 */
  summary: ['notifications', 'summary'] as const,
};

export const NOTIFICATION_SUMMARY_PATH = '/api/notifications/summary';

const fetchNotificationSummary = async (
  signal: AbortSignal,
): Promise<NotificationSummary> => {
  // biome-ignore lint/plugin: まだ Hono に移していない API（ほかの route.ts とまとめて移す）
  const response = await fetch(NOTIFICATION_SUMMARY_PATH, {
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
