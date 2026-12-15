import {
  CalendarBlank,
  CalendarCheck,
  CalendarX,
  ChatCentered,
  ChatCenteredText,
  Check,
  FileText,
  UserCheck,
  UserMinus,
  UserPlus,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { buildNotificationView } from '../../buildNotificationView';
import { formatNotificationTime } from '../../formatNotificationTime';
import * as styles from './styles';

import type { Enums } from '@/db/types';
import type { NotificationItem } from '../../interface';

type NotificationRowProps = {
  notification: NotificationItem;
  /** 時刻の表示（今日・昨日・それより前）の基準。一覧で1つの「今」をそろえて渡す。 */
  now: Date;
  /** 押したとき。移る前に呼ぶ（既読にする）。 */
  onOpen: (notification: NotificationItem) => void;
};

type Tone = 'info' | 'success' | 'neutral';
// /ssr の入口は Icon 型を出していないので、アイコンの部品から型を導く
type TypeIcon = typeof UserPlus;

// 種類ごとのアイコンと地の色（モックの types に合わせる）
const TYPE_APPEARANCE = {
  APPLICATION_RECEIVED: { icon: UserPlus, tone: 'info' },
  APPLICATION_APPROVED: { icon: Check, tone: 'success' },
  PARTICIPANT_ADDED: { icon: UserCheck, tone: 'success' },
  PARTICIPANT_WITHDRAWN: { icon: UserMinus, tone: 'neutral' },
  SCHEDULE_REQUESTED_ON_APPROVAL: { icon: CalendarBlank, tone: 'info' },
  DATE_CONFIRMED: { icon: CalendarCheck, tone: 'success' },
  SESSION_CANCELLED: { icon: CalendarX, tone: 'neutral' },
  CHARACTER_SHEET_REQUESTED: { icon: FileText, tone: 'info' },
  FEEDBACK_STATUS_CHANGED: { icon: ChatCentered, tone: 'neutral' },
  FEEDBACK_COMMENT: { icon: ChatCenteredText, tone: 'neutral' },
} as const satisfies Record<
  Enums<'notification_type'>,
  { icon: TypeIcon; tone: Tone }
>;

/** 通知の一覧の1行。押すとその通知の画面に移る。 */
export const NotificationRow = ({
  notification,
  now,
  onOpen,
}: NotificationRowProps) => {
  const view = buildNotificationView(notification);
  if (isNil(view)) return null;

  const { icon: TypeIcon, tone } = TYPE_APPEARANCE[notification.type];
  const isUnread = !notification.is_read;

  return (
    <li>
      <Link
        href={view.href}
        className={styles.notificationRow_link}
        onClick={() => onOpen(notification)}
      >
        <span
          aria-hidden="true"
          className={styles.notificationRow_icon({ tone })}
        >
          <TypeIcon size={16} />
        </span>
        <span className={styles.notificationRow_body}>
          <span className={styles.notificationRow_kind}>{view.kind}</span>
          <strong
            data-part="title"
            className={styles.notificationRow_title({ unread: isUnread })}
          >
            {view.title}
          </strong>
          {!isNil(view.detail) && (
            <span data-part="detail" className={styles.notificationRow_detail}>
              {view.detail}
            </span>
          )}
        </span>
        <span className={styles.notificationRow_meta}>
          <time
            dateTime={notification.created_at}
            className={styles.notificationRow_time}
          >
            {formatNotificationTime(notification.created_at, now)}
          </time>
          {isUnread && (
            <span className={styles.notificationRow_unread}>
              <span
                aria-hidden="true"
                className={styles.notificationRow_unreadDot}
              />
              未読
            </span>
          )}
        </span>
      </Link>
    </li>
  );
};

export type { NotificationRowProps };
