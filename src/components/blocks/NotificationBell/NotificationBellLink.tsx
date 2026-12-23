'use client';

import Link from 'next/link';

import { BellIcon, bellLabel } from './BellIcon';
import * as styles from './styles';
import { useNotificationSummary } from './useNotificationSummary';

/** スマホのヘッダーの通知のボタン。パネルを開かず、通知の画面に移る（bell.mobile-to-list）。 */
export const NotificationBellLink = () => {
  const { unreadCount, failure } = useNotificationSummary();

  return (
    <Link
      href="/notifications"
      aria-label={bellLabel({ unreadCount, failure })}
      className={styles.bell}
    >
      <BellIcon unreadCount={unreadCount} failure={failure} />
    </Link>
  );
};
