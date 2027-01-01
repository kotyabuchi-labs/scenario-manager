import {
  BookOpen,
  CalendarBlank,
  CalendarCheck,
  ChatCentered,
  Clock,
  PlayCircle,
  UserPlus,
} from '@phosphor-icons/react/ssr';

import type { NotificationKind } from './notificationKinds';

type NotificationKindIconProps = { kind: NotificationKind };

/** 通知の種類のアイコン。大きさは親の文字の大きさに従う。 */
export const NotificationKindIcon = ({ kind }: NotificationKindIconProps) => {
  switch (kind) {
    case 'PARTICIPATION':
    case 'APPLICATION':
      return <UserPlus />;
    case 'SESSION_CHANGE':
      return <BookOpen />;
    case 'VIDEO':
      return <PlayCircle />;
    case 'FEEDBACK':
      return <ChatCentered />;
    case 'SESSION_REQUEST':
    case 'SESSION_DAY_BEFORE':
    case 'SCHEDULE_NOT_SUBMITTED':
      return <CalendarBlank />;
    case 'SESSION_HOUR_BEFORE':
      return <Clock />;
    case 'DATE_DECISION':
    case 'DATE_NOT_CONFIRMED':
      return <CalendarCheck />;
    default: {
      // 種類を足したら、ここが型エラーになってアイコンの書き忘れに気づける
      const unhandled: never = kind;
      return unhandled;
    }
  }
};
