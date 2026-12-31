import Link from 'next/link';
import { isNil } from 'ramda';

import { NotificationTypeIcon } from './NotificationTypeIcon';
import * as styles from './styles';

import { buildNotificationView } from '@/app/(main)/notifications/buildNotificationView';
import { formatNotificationTime } from '@/app/(main)/notifications/formatNotificationTime';

import type { NotificationItem } from '@/app/(main)/notifications/interface';
import type { Enums } from '@/db/types';

type NotificationRowProps = {
  notification: NotificationItem;
  /** 時刻の表示（今日・昨日・それより前）の基準。一覧で1つの「今」をそろえて渡す。 */
  now: Date;
  /** 押したとき。移る前に呼ぶ（既読にする）。 */
  onOpen: (notification: NotificationItem) => void;
  /** regular: 通知の画面。compact: ヘッダーのベルのパネル */
  density?: 'regular' | 'compact';
  /** 一覧から外れて消えるところか。上に閉じる動きを付け、操作と読み上げの対象から外す */
  isLeaving?: boolean;
};

type Tone = 'info' | 'success' | 'neutral';

// 種類ごとの地の色（モックの types に合わせる）。アイコンは NotificationTypeIcon に分ける
// （台帳の抽出は、対応表から引いた部品を追えない）
const TYPE_TONE = {
  SESSION_INVITED: 'info',
  APPLICATION_RECEIVED: 'info',
  APPLICATION_APPROVED: 'success',
  APPLICATION_REJECTED: 'neutral',
  PARTICIPANT_ADDED: 'success',
  KEEPER_REPLACED: 'neutral',
  PARTICIPANT_WITHDRAWN: 'neutral',
  PARTICIPANT_REMOVED: 'neutral',
  SCHEDULE_REQUESTED_ON_APPROVAL: 'info',
  SCHEDULE_REQUESTED_ON_RESCHEDULE: 'info',
  DATE_CONFIRMED: 'success',
  SCENARIO_DECIDED: 'success',
  SESSION_CANCELLED: 'neutral',
  CHARACTER_SHEET_REQUESTED: 'info',
  VIDEO_REGISTERED: 'info',
  FEEDBACK_STATUS_CHANGED: 'neutral',
  FEEDBACK_COMMENT: 'neutral',
} as const satisfies Record<Enums<'notification_type'>, Tone>;

/** 通知の一覧の1行。押すとその通知の画面に移る。移る先の無い通知はリンクにしない。 */
export const NotificationRow = ({
  notification,
  now,
  onOpen,
  density = 'regular',
  isLeaving = false,
}: NotificationRowProps) => {
  const view = buildNotificationView(notification);
  if (isNil(view)) return null;

  const tone = TYPE_TONE[notification.type];
  const isUnread = !notification.is_read;
  const content = (
    <>
      <span
        aria-hidden="true"
        className={styles.notificationRow_icon({ density, tone })}
      >
        <NotificationTypeIcon type={notification.type} />
      </span>
      <span className={styles.notificationRow_body}>
        <span className={styles.notificationRow_kind({ density })}>
          {view.kind}
        </span>
        <strong
          data-part="title"
          className={styles.notificationRow_title({
            density,
            unread: isUnread,
          })}
        >
          {view.title}
        </strong>
        {!isNil(view.detail) && (
          <span
            data-part="detail"
            className={styles.notificationRow_detail({
              full: view.isDetailFull,
            })}
          >
            {view.detail}
          </span>
        )}
      </span>
      <span className={styles.notificationRow_meta}>
        <time
          dateTime={notification.created_at}
          className={styles.notificationRow_time({ density })}
        >
          {formatNotificationTime(notification.created_at, now)}
        </time>
        {isUnread && (
          <span className={styles.notificationRow_unread}>
            <span className={styles.notificationRow_srOnly}>未読</span>
          </span>
        )}
      </span>
    </>
  );

  if (isNil(view.href)) {
    return (
      <li
        className={styles.notificationRow_item({ isLeaving })}
        inert={isLeaving}
      >
        <div className={styles.notificationRow_content({ density })}>
          {content}
        </div>
      </li>
    );
  }

  return (
    <li
      className={styles.notificationRow_item({ isLeaving })}
      inert={isLeaving}
    >
      <Link
        href={view.href}
        className={styles.notificationRow_content({ density, linked: true })}
        onClick={() => onOpen(notification)}
      >
        {content}
      </Link>
    </li>
  );
};

export type { NotificationRowProps };
