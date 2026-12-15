import { filterByCategory } from '../../filterByCategory';
import { NOTIFICATION_CATEGORY_FILTERS } from '../../searchParams';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Divider } from '@/components/elements/Divider';

import type { NotificationItem } from '../../interface';
import type { NotificationCategoryFilter } from '../../searchParams';

type NotificationCategoriesProps = {
  notifications: NotificationItem[];
  selected: NotificationCategoryFilter;
  onSelect: (category: NotificationCategoryFilter) => void;
};

const CATEGORY_NAMES = {
  all: 'すべて',
  session: 'セッション',
  feedback: 'フィードバック',
} as const satisfies Record<NotificationCategoryFilter, string>;

/** 通知の画面の左の列。種類ごとの件数を出し、押した種類で一覧を絞り込む。 */
export const NotificationCategories = ({
  notifications,
  selected,
  onSelect,
}: NotificationCategoriesProps) => {
  const countOf = (category: NotificationCategoryFilter) =>
    filterByCategory(notifications, category).length;

  return (
    <BrowsePanel aria-labelledby="notification-categories-title">
      <div className={styles.categories_body}>
        <h2
          id="notification-categories-title"
          className={styles.categories_title}
        >
          通知の種類
        </h2>
        <ul
          aria-labelledby="notification-categories-title"
          className={styles.categories_list}
        >
          {NOTIFICATION_CATEGORY_FILTERS.map((category) => (
            <li key={category}>
              <button
                type="button"
                aria-pressed={selected === category}
                className={styles.categories_item}
                onClick={() => onSelect(category)}
              >
                <span>{CATEGORY_NAMES[category]}</span>
                <span className={styles.categories_count}>
                  {countOf(category)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <Divider />
        <p className={styles.categories_note}>
          通知は届いてから半年たつと消えます。押すと既読になり、その画面へ移ります。最初は未読の通知だけを出します。
        </p>
      </div>
    </BrowsePanel>
  );
};

export type { NotificationCategoriesProps };
