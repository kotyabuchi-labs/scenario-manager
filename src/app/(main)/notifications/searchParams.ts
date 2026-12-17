import { parseAsStringLiteral } from 'nuqs/server';

/** 通知の種類のまとまり（list.filter-category）。all はすべての種類。絞り込みの URL とまとめての既読で使う。 */
export const NOTIFICATION_CATEGORY_FILTERS = [
  'all',
  'session',
  'feedback',
] as const;

/** 「未読だけ / すべて」（list.default-unread）。最初は未読だけを出す。 */
export const NOTIFICATION_VIEWS = ['unread', 'all'] as const;

export const searchParamsParsers = {
  category: parseAsStringLiteral(NOTIFICATION_CATEGORY_FILTERS).withDefault(
    'all',
  ),
  view: parseAsStringLiteral(NOTIFICATION_VIEWS).withDefault('unread'),
};

type NotificationCategory = (typeof NOTIFICATION_CATEGORY_FILTERS)[number];
type NotificationViewMode = (typeof NOTIFICATION_VIEWS)[number];

export type { NotificationCategory, NotificationViewMode };
