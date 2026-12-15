import { NotificationTypes } from '@/db/enum';

import type { NotificationItem } from './interface';
import type { NotificationCategoryFilter } from './searchParams';

/** 種類の絞り込み（list.filter-category）。all はそのまま返す。件数と一覧で同じ決まりを使う。 */
export const filterByCategory = (
  notifications: NotificationItem[],
  category: NotificationCategoryFilter,
): NotificationItem[] =>
  category === 'all'
    ? notifications
    : notifications.filter(
        ({ type }) => NotificationTypes[type].category === category,
      );
