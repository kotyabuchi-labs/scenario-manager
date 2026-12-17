'use client';

import Link from 'next/link';

import { BellIcon, bellLabel } from './BellIcon';
import * as styles from './styles';
import { useNotificationSummary } from './useNotificationSummary';

/** スマホのヘッダーの通知のボタン。パネルを開かず、通知の画面に移る（bell.mobile-to-list）。 */
export const NotificationBellLink = () => {
  const { unreadCount } = useNotificationSummary();

  return (
    <Link
      href="/notifications"
      aria-label={bellLabel(unreadCount)}
      className={styles.bell}
    >
      <BellIcon unreadCount={unreadCount} />
    </Link>
  );
};
