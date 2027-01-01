import {
  BookOpen,
  CalendarBlank,
  CalendarCheck,
  CalendarX,
  ChatCentered,
  ChatCenteredText,
  Check,
  EnvelopeSimple,
  FileText,
  PlayCircle,
  UserCheck,
  UserMinus,
  UserPlus,
  UsersThree,
  X,
} from '@phosphor-icons/react/ssr';

import type { Enums } from '@/db/types';

type NotificationTypeIconProps = { type: Enums<'notification_type'> };

/** 通知の種類のアイコン（モックの types に合わせる）。大きさは親の文字の大きさに従う。 */
export const NotificationTypeIcon = ({ type }: NotificationTypeIconProps) => {
  switch (type) {
    case 'SESSION_INVITED':
      return <EnvelopeSimple />;
    case 'APPLICATION_RECEIVED':
      return <UserPlus />;
    case 'APPLICATION_APPROVED':
      return <Check />;
    case 'APPLICATION_REJECTED':
      return <X />;
    case 'PARTICIPANT_ADDED':
      return <UserCheck />;
    case 'KEEPER_REPLACED':
      return <UsersThree />;
    case 'PARTICIPANT_WITHDRAWN':
    case 'PARTICIPANT_REMOVED':
      return <UserMinus />;
    case 'SCHEDULE_REQUESTED_ON_APPROVAL':
    case 'SCHEDULE_REQUESTED_ON_RESCHEDULE':
      return <CalendarBlank />;
    case 'DATE_CONFIRMED':
      return <CalendarCheck />;
    case 'SCENARIO_DECIDED':
      return <BookOpen />;
    case 'SESSION_CANCELLED':
      return <CalendarX />;
    case 'CHARACTER_SHEET_REQUESTED':
      return <FileText />;
    case 'VIDEO_REGISTERED':
      return <PlayCircle />;
    case 'FEEDBACK_STATUS_CHANGED':
      return <ChatCentered />;
    case 'FEEDBACK_COMMENT':
      return <ChatCenteredText />;
    default: {
      // 種類を足したら、ここが型エラーになってアイコンの書き忘れに気づける
      const unhandled: never = type;
      return unhandled;
    }
  }
};
