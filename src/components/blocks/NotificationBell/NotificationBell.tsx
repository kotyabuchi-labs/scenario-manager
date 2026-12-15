'use client';

import { useState } from 'react';
import { Popover } from '@ark-ui/react/popover';
import { Portal } from '@ark-ui/react/portal';
import { Bell } from '@phosphor-icons/react/ssr';

import { NotificationPanel } from './NotificationPanel';
import * as styles from './styles';
import { useNotificationSummary } from './useNotificationSummary';
import { useSummaryRead } from './useSummaryRead';

import type { NotificationItem } from '@/app/(main)/notifications/interface';

// バッジに出す件数の上限（bell.badge-cap）。超えたら「99+」
const BADGE_CAP = 99;
// パネルとボタンの間（モック: ボタンの下 12px）
const PANEL_OFFSET = 12;

/** ヘッダーの通知のボタン。未読の件数をバッジで出し、押すと新しい通知のパネルを開く（PC）。 */
export const NotificationBell = () => {
  const { unreadCount, latest } = useNotificationSummary();
  const { markAllRead, markOneRead } = useSummaryRead();
  const [isOpen, setIsOpen] = useState(false);
  const label = unreadCount > 0 ? `通知（未読 ${unreadCount}件）` : '通知';

  const handleOpenRow = (notification: NotificationItem) => {
    markOneRead(notification);
    setIsOpen(false);
  };

  return (
    <Popover.Root
      open={isOpen}
      onOpenChange={({ open }) => setIsOpen(open)}
      positioning={{
        placement: 'bottom-end',
        offset: { mainAxis: PANEL_OFFSET },
      }}
      lazyMount
      unmountOnExit
    >
      <Popover.Trigger aria-label={label} className={styles.bell}>
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-part="badge"
            aria-hidden="true"
            className={styles.bell_badge}
          >
            {unreadCount > BADGE_CAP ? `${BADGE_CAP}+` : unreadCount}
          </span>
        )}
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content aria-label="最近の通知" className={styles.panel}>
            <NotificationPanel
              unreadCount={unreadCount}
              latest={latest}
              onMarkAllRead={markAllRead}
              onOpenRow={handleOpenRow}
              onShowAll={() => setIsOpen(false)}
            />
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
};
