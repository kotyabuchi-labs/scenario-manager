import { filterByCategory } from '../../filterByCategory';
import { NOTIFICATION_CATEGORY_FILTERS } from '../../searchParams';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { Divider } from '@/components/elements/Divider';
import { SelectionIndicator } from '@/components/elements/selection-indicator';
import { host } from '@/components/elements/selection-indicator/styles';
import { underlineLabel } from '@/styles/interaction';

import type { NotificationItem } from '../../interface';
import type { NotificationCategory } from '../../searchParams';

type NotificationCategoriesProps = {
  notifications: NotificationItem[];
  selected: NotificationCategory;
  onSelect: (category: NotificationCategory) => void;
};

const CATEGORY_NAMES = {
  all: 'すべて',
  session: 'セッション',
  feedback: 'フィードバック',
} as const satisfies Record<NotificationCategory, string>;

/** 通知の画面の左の列。種類ごとの件数を出し、押した種類で一覧を絞り込む。 */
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
                  {CATEGORY_NAMES[category]}
                </span>
                <Badge size="sm" variant="muted">
                  {countOf(category)}
                </Badge>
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
