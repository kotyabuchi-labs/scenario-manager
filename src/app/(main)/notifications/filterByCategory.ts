import { NotificationTypes } from '@/db/enum';

import type { NotificationItem } from './interface';
import type { NotificationCategorySelection } from './searchParams';

/** 種類の絞り込み（list.filter-category）。all はそのまま返し、none は1件も返さない。件数と一覧で同じ決まりを使う。 */
export const filterByCategory = (
  notifications: NotificationItem[],
  category: NotificationCategorySelection,
): NotificationItem[] =>
  category === 'all'
    ? notifications
    : notifications.filter(
        ({ type }) => NotificationTypes[type].category === category,
      );
