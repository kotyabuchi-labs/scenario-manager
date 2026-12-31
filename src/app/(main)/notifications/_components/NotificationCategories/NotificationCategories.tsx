import { filterByCategory } from '../../filterByCategory';
import { NOTIFICATION_CATEGORY_FILTERS } from '../../searchParams';
import { NOTIFICATION_CATEGORY_NAMES } from '../notificationCategoryNames';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { SelectionIndicator } from '@/components/elements/selection-indicator';
import { host } from '@/components/elements/selection-indicator/styles';
import { underlineLabel } from '@/styles/interaction';

import type { NotificationItem } from '../../interface';
import type {
  NotificationCategory,
  NotificationCategorySelection,
} from '../../searchParams';

type NotificationCategoriesProps = {
  notifications: NotificationItem[];
  selected: NotificationCategorySelection;
  onSelect: (category: NotificationCategory) => void;
};

/** 通知の画面の左の列（2列に並ぶ幅だけ）。種類ごとの件数を出し、押した種類で一覧を絞り込む。 */
export const NotificationCategories = ({
  notifications,
  selected,
  onSelect,
}: NotificationCategoriesProps) => {
  const countOf = (category: NotificationCategory) =>
    filterByCategory(notifications, category).length;

  return (
    <BrowsePanel aria-labelledby="notification-categories-title">
      <div className={`${styles.categories_body} ${host}`}>
        <SelectionIndicator />
        <BrowsePanelHeader
          id="notification-categories-title"
          title="通知の種類"
        />
        <ul
          aria-labelledby="notification-categories-title"
          className={styles.categories_list}
        >
          {NOTIFICATION_CATEGORY_FILTERS.map((category) => (
            <li key={category}>
              <button
                type="button"
                aria-pressed={selected === category}
                className={`group ${styles.categories_item}`}
                onClick={() => onSelect(category)}
              >
                <span className={underlineLabel}>
                  {NOTIFICATION_CATEGORY_NAMES[category]}
                </span>
                <Badge size="sm" variant="muted">
                  {countOf(category)}
                </Badge>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BrowsePanel>
  );
};

export type { NotificationCategoriesProps };
