'use client';

import { useRef, useState } from 'react';
import { Popover } from '@ark-ui/react/popover';
import { Portal } from '@ark-ui/react/portal';

import { BellIcon, bellLabel } from './BellIcon';
import { NotificationPanel } from './NotificationPanel';
import * as styles from './styles';
import { useNotificationSummary } from './useNotificationSummary';
import { useSummaryRead } from './useSummaryRead';

import type { NotificationItem } from '@/app/(main)/notifications/interface';

// パネルとボタンの間（モック: ボタンの下 12px）
const PANEL_OFFSET = 12;

/** ヘッダーの通知のボタン。未読の件数をバッジで出し、押すと新しい通知のパネルを開く（PC）。 */
export const NotificationBell = () => {
  const { unreadCount, latest, failure, isRetrying, retry } =
    useNotificationSummary();
  const { markAllRead, markOneRead } = useSummaryRead();
  const [isOpen, setIsOpen] = useState(false);
  const panelTitleRef = useRef<HTMLParagraphElement>(null);

  const handleOpenRow = (notification: NotificationItem) => {
    markOneRead(notification);
    setIsOpen(false);
  };

  const handleRetry = async () => {
    const pressed = document.activeElement;
    if (!(await retry())) return;
    // 取得できると押したボタンが消えるので、フォーカスを見出しに移す。待つ間にほかへ移っていれば動かさない
    const { activeElement, body } = document;
    if (activeElement === pressed || activeElement === body)
      panelTitleRef.current?.focus();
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
      <Popover.Trigger
        aria-label={bellLabel({ unreadCount, failure })}
        className={styles.bell}
      >
        <BellIcon unreadCount={unreadCount} failure={failure} />
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content aria-label="最近の通知" className={styles.panel}>
            <NotificationPanel
              unreadCount={unreadCount}
              latest={latest}
              failure={failure}
              isRetrying={isRetrying}
              titleRef={panelTitleRef}
              onRetry={handleRetry}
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
