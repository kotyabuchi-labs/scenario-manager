import { isNil } from 'ramda';

import { notificationHref } from './notificationHref';

import {
  buildNotificationText,
  isNonMemberNotificationType,
} from '@/lib/notificationText';

import type { Route } from 'next';
import type { NotificationText } from '@/lib/notificationText';
import type { NotificationItem } from './interface';

/** 通知の1行の表示。1行目（title）と2行目（detail）と、押したときに移る先。 */
type NotificationRowView = NotificationText & {
  /** detail を途中で切らずに全文出すか。主催者の書いた文は、ほかに読む場所が無いので全文を出す */
  isDetailFull: boolean;
  /** 移る先が無い通知は null */
  href: Route | null;
};

/** 移る先。対象を読めない通知は null */
const findHref = ({
  type,
  session,
  feedback,
  left_session_link_id: linkId,
}: NotificationItem): Route | null => {
  if (!isNil(feedback)) {
    return notificationHref({
      category: 'feedback',
      feedbackId: feedback.feedback_id,
    });
  }
  // 参加していない人に届く通知では、URL を開けば見られるセッションの ID を left_session_link_id が持つ
  const sessionId = session?.game_session_id ?? linkId;
  return isNil(sessionId)
    ? null
    : notificationHref({
        category: 'session',
        type,
        sessionId,
        scenarioId: session?.scenario?.scenario_id,
      });
};

/**
 * 通知1件から、行に出す文言と移る先を組み立てる（text-built-on-display）。
 * 対象（セッション・フィードバック）が読めない通知は組み立てない（null）。
 * 対象を消すと通知も消えるので、通常は起きない。
 */
export const buildNotificationView = (
  item: NotificationItem,
): NotificationRowView | null => {
  const isNonMember = isNonMemberNotificationType(item.type);
  const text = buildNotificationText(
    item,
    // 参加していない人に届く通知の名前は、セッションを読めなくなった人にも返る left_session_name を使う
    (isNonMember ? item.left_session_name : item.session?.session_name) ?? null,
  );
  if (isNil(text)) return null;
  return {
    ...text,
    isDetailFull: isNonMember || !isNil(item.organizer_message),
    href: findHref(item),
  };
};
