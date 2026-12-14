import { notificationsGrid, notificationsShell } from '../../styles';
import { NotificationCategories } from '../NotificationCategories';
import { NotificationList } from '../NotificationList';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { NotificationItem } from '../../interface';

type NotificationsContentProps = {
  notifications: NotificationItem[];
  /** 時刻とまとまりの基準。サーバーで読んだ時点の「今」。 */
  now: Date;
};

/** 通知の画面の本体。左に種類ごとの件数と説明、右に日ごとの一覧を出す。 */
export const NotificationsContent = ({
  notifications,
  now,
}: NotificationsContentProps) => {
  const unreadCount = notifications.filter(({ is_read }) => !is_read).length;

  return (
    <div className={notificationsShell}>
      <div className={notificationsGrid}>
        <NotificationCategories notifications={notifications} />
        <BrowsePanel layout="list" aria-labelledby="notifications-title">
          <div className={styles.main_body}>
            <div className={styles.main_header}>
              <h1 id="notifications-title" className={styles.main_title}>
                通知
              </h1>
              <p className={styles.main_unread}>未読 {unreadCount}件</p>
            </div>
            <NotificationList notifications={notifications} now={now} />
          </div>
        </BrowsePanel>
      </div>
    </div>
  );
};

export type { NotificationsContentProps };
