import { parseAsStringLiteral } from 'nuqs/server';

/** 種類の絞り込み（list.filter-category）。all はすべての種類を出す。 */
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

type NotificationCategoryFilter =
  (typeof NOTIFICATION_CATEGORY_FILTERS)[number];
type NotificationView = (typeof NOTIFICATION_VIEWS)[number];

export type { NotificationCategoryFilter, NotificationView };
