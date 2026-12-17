import type { listNotifications } from './adapter';

type ListResult = Awaited<ReturnType<typeof listNotifications>>;

/** 通知の1行。対象（操作した人・セッション・フィードバック・コメント）を埋め込む。 */
type NotificationItem = Extract<ListResult, { success: true }>['data'][number];

/** ベル用の要約。未読の件数と、新しい通知。 */
type NotificationSummary = {
  unreadCount: number;
  latest: NotificationItem[];
};

export type { NotificationItem, NotificationSummary };
