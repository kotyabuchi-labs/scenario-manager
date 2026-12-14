import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Divider } from '@/components/elements/Divider';
import { NotificationTypes } from '@/db/enum';

import type { NotificationItem } from '../../interface';

type NotificationCategoriesProps = {
  notifications: NotificationItem[];
};

/** 通知の画面の左の列。種類ごとの件数と、通知が消える時期の説明を出す。 */
export const NotificationCategories = ({
  notifications,
}: NotificationCategoriesProps) => {
  const countOf = (category: 'session' | 'feedback') =>
    notifications.filter(
      ({ type }) => NotificationTypes[type].category === category,
    ).length;
  const categories = [
    { id: 'all', name: 'すべて', count: notifications.length },
    { id: 'session', name: 'セッション', count: countOf('session') },
    { id: 'feedback', name: 'フィードバック', count: countOf('feedback') },
  ];

  return (
    <BrowsePanel aria-labelledby="notification-categories-title">
      <div className={styles.categories_body}>
        <h2
          id="notification-categories-title"
          className={styles.categories_title}
        >
          通知の種類
        </h2>
        <ul className={styles.categories_list}>
          {categories.map(({ id, name, count }) => (
            <li key={id} className={styles.categories_item}>
              <span>{name}</span>
              <span className={styles.categories_count}>{count}</span>
            </li>
          ))}
        </ul>
        <Divider />
        <p className={styles.categories_note}>
          通知は届いてから半年たつと消えます。押すと既読になり、その画面へ移ります。
        </p>
      </div>
    </BrowsePanel>
  );
};

export type { NotificationCategoriesProps };
