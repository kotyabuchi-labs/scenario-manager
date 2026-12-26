import type { Route } from 'next';
import type { Enums } from '@/db/types';

/** 通知を押したときに移る先を決めるのに要る、通知の対象。 */
type NotificationTarget =
  | { category: 'session'; type: Enums<'notification_type'>; sessionId: string }
  | { category: 'feedback'; feedbackId: string };

/**
 * 通知を押したときに移る先。招待は募集の詳細、参加申請が届いた通知は参加申請の画面、
 * スケジュールの提出の依頼はスケジュールの提出の画面、そのほかのセッションの通知は詳細、
 * フィードバックの通知はそのフィードバックの詳細に移る。
 */
export const notificationHref = (target: NotificationTarget): Route => {
  if (target.category === 'feedback') {
    return `/feedback/${target.feedbackId}` as Route;
  }
  const sessionPath = `/sessions/${target.sessionId}`;
  switch (target.type) {
    case 'SESSION_INVITED':
      return `/recruitments/${target.sessionId}` as Route;
    case 'APPLICATION_RECEIVED':
      return `${sessionPath}/applications` as Route;
    case 'SCHEDULE_REQUESTED_ON_APPROVAL':
    case 'SCHEDULE_REQUESTED_ON_RESCHEDULE':
      return `${sessionPath}/schedule/availability` as Route;
    default:
      return sessionPath as Route;
  }
};

export type { NotificationTarget };
