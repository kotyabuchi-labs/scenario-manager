import { isNil } from 'ramda';

import { notificationHref } from './notificationHref';

import { FeedbackStatuses, NotificationTypes } from '@/db/enum';
import {
  formatSessionDateLong,
  formatSessionTime,
  getConfirmedTimeBlocks,
  getFirstSessionSchedule,
  getNewlyConfirmedTimeBlocks,
} from '@/lib/sessionSchedule';

import type { Route } from 'next';
import type { NotificationItem } from './interface';

/** 通知の1行の表示。1行目（title）と2行目（detail）と、押したときに移る先。 */
type NotificationRowView = {
  kind: string;
  title: string;
  detail: string | null;
  /** detail を途中で切らずに全文出すか。主催者の書いた文は、ほかに読む場所が無いので全文を出す */
  isDetailFull: boolean;
  /** 移る先が無い通知は null */
  href: Route | null;
};

type NotificationLines = Pick<NotificationRowView, 'title' | 'detail'>;
type Session = NonNullable<NotificationItem['session']>;
type Feedback = NonNullable<NotificationItem['feedback']>;
type NotificationType = NotificationItem['type'];

/** 参加していない人に届く通知の種類（招待された・外れた）。受け手がセッションを読めないことがある。 */
const NON_MEMBER_TYPES = [
  'SESSION_INVITED',
  'KEEPER_REPLACED',
  'APPLICATION_REJECTED',
  'PARTICIPANT_REMOVED',
] as const satisfies NotificationType[];
type NonMemberNotificationType = (typeof NON_MEMBER_TYPES)[number];

const isNonMemberNotificationType = (
  type: NotificationType,
): type is NonMemberNotificationType =>
  NON_MEMBER_TYPES.some((nonMemberType) => nonMemberType === type);

/** セッションの通知の種類（NotificationTypes の category が session のもの）。参加していない人に届く通知は除く。 */
type SessionNotificationType = Exclude<
  {
    [Type in NotificationType]: (typeof NotificationTypes)[Type]['category'] extends 'session'
      ? Type
      : never;
  }[NotificationType],
  NonMemberNotificationType
>;

const isSessionNotificationType = (
  type: Exclude<NotificationType, NonMemberNotificationType>,
): type is SessionNotificationType =>
  NotificationTypes[type].category === 'session';

// 操作した人が退会していると actor は null になる（notifications.display.actor-deleted）
const actorName = (actor: NotificationItem['actor']) =>
  isNil(actor) ? '退会したユーザー' : `${actor.nickname}さん`;

/** 表示する時点で確定している日程のうち、通知のあとに始まるいちばん早いものを「12月5日（土） 13:00〜18:00」にする。 */
const confirmedSchedule = (
  session: Session,
  notifiedAt: string,
): string | null => {
  const schedule = getFirstSessionSchedule(
    getNewlyConfirmedTimeBlocks(
      getConfirmedTimeBlocks(
        session.schedule_phase,
        session.schedule_blocks,
      ).map(({ start_at, end_at }) => ({ startAt: start_at, endAt: end_at })),
      notifiedAt,
    ),
    null,
  );
  if (isNil(schedule)) return null;
  const time = formatSessionTime(schedule);
  const date = formatSessionDateLong(schedule.date);
  return time === '' ? date : `${date} ${time}`;
};

const sessionLines = (
  type: SessionNotificationType,
  {
    actor,
    created_at: createdAt,
    organizer_message: organizerMessage,
  }: NotificationItem,
  session: Session,
): NotificationLines => {
  const name = `「${session.session_name}」`;
  switch (type) {
    case 'APPLICATION_RECEIVED':
      return {
        title: `${actorName(actor)}が${name}に参加を申請しました`,
        detail: null,
      };
    case 'APPLICATION_APPROVED':
      return { title: `${name}への参加が承認されました`, detail: null };
    case 'PARTICIPANT_ADDED':
      return { title: `${name}の参加者に追加されました`, detail: null };
    case 'PARTICIPANT_WITHDRAWN':
      return {
        title: `${actorName(actor)}が${name}を辞退しました`,
        detail: null,
      };
    case 'SCHEDULE_REQUESTED_ON_APPROVAL':
      return {
        title: `${name}への参加が承認されました。スケジュール調整に参加してください`,
        detail: null,
      };
    case 'SCHEDULE_REQUESTED_ON_RESCHEDULE':
      return {
        title: `${name}の日程を再調整します。スケジュールを見直してください`,
        detail: organizerMessage,
      };
    case 'DATE_CONFIRMED':
      return {
        title: `${name}の日程が決まりました`,
        detail: confirmedSchedule(session, createdAt),
      };
    case 'SCENARIO_DECIDED':
      return {
        title: `${name}のシナリオが決まりました`,
        detail: session.scenario?.name ?? null,
      };
    case 'SESSION_CANCELLED':
      return { title: `${name}が中止になりました`, detail: null };
    case 'CHARACTER_SHEET_REQUESTED':
      return { title: `${name}のキャラシを登録してください`, detail: null };
    case 'VIDEO_REGISTERED':
      return {
        title: `${actorName(actor)}が${name}のプレイ動画を登録しました`,
        detail: null,
      };
    default: {
      // セッションの種類を足したら、ここが型エラーになって文言の書き忘れに気づける
      const unhandled: never = type;
      return unhandled;
    }
  }
};

/** 参加していない人に届く通知の文言。主催者が書いた理由・メッセージは、通知が持つ。 */
const nonMemberLines = (
  type: NonMemberNotificationType,
  name: string,
  { actor, organizer_message: organizerMessage }: NotificationItem,
): NotificationLines => {
  switch (type) {
    case 'SESSION_INVITED':
      return {
        title: `${actorName(actor)}から「${name}」に招待されました`,
        detail: null,
      };
    case 'KEEPER_REPLACED':
      return { title: `「${name}」の GM が交代しました`, detail: null };
    case 'APPLICATION_REJECTED':
      return {
        title: `「${name}」への参加申請は見送りになりました`,
        detail: organizerMessage,
      };
    case 'PARTICIPANT_REMOVED':
      return {
        title: `「${name}」の参加者から外れました`,
        detail: organizerMessage,
      };
    default: {
      const unhandled: never = type;
      return unhandled;
    }
  }
};

/**
 * 参加していない人に届く通知の表示。名前は、セッションを読めなくなった人にも返る left_session_name を使う。
 * 詳細に移れるのは、今もセッションを読める人（全体公開か、主催者のフォロワー）と、
 * URL を開けば見られるセッション（left_session_link_id）のときだけ。
 */
const nonMemberView = (
  type: NonMemberNotificationType,
  item: NotificationItem,
): NotificationRowView | null => {
  const {
    session,
    left_session_name: name,
    left_session_link_id: linkId,
  } = item;
  if (isNil(name)) return null;
  const sessionId = session?.game_session_id ?? linkId;
  return {
    kind: NotificationTypes[type].label,
    ...nonMemberLines(type, name, item),
    isDetailFull: true,
    href: isNil(sessionId)
      ? null
      : notificationHref({ category: 'session', type, sessionId }),
  };
};

/** フィードバックの通知の文言。状態の変更で、変わった後の状態が読めなければ組み立てない（null）。 */
const feedbackLines = (
  item: NotificationItem,
  feedback: Feedback,
): NotificationLines | null => {
  const name = `「${feedback.title}」`;
  if (item.type === 'FEEDBACK_COMMENT') {
    return {
      title: `${name}に運営がコメントしました`,
      detail: item.comment?.content ?? null,
    };
  }
  if (isNil(item.feedback_status)) return null;
  return {
    title: `${name}が${FeedbackStatuses[item.feedback_status].label}になりました`,
    detail: null,
  };
};

/**
 * 通知1件から、行に出す文言と移る先を組み立てる（text-built-on-display）。
 * 対象（セッション・フィードバック）が読めない通知は組み立てない（null）。
 * 対象を消すと通知も消えるので、通常は起きない。
 */
export const buildNotificationView = (
  item: NotificationItem,
): NotificationRowView | null => {
  const { type } = item;
  if (isNonMemberNotificationType(type)) return nonMemberView(type, item);

  const kind = NotificationTypes[type].label;

  if (isSessionNotificationType(type)) {
    if (isNil(item.session)) return null;
    return {
      kind,
      ...sessionLines(type, item, item.session),
      isDetailFull: !isNil(item.organizer_message),
      href: notificationHref({
        category: 'session',
        type,
        sessionId: item.session.game_session_id,
        scenarioId: item.session.scenario?.scenario_id,
      }),
    };
  }

  if (isNil(item.feedback)) return null;
  const lines = feedbackLines(item, item.feedback);
  if (isNil(lines)) return null;
  return {
    kind,
    ...lines,
    isDetailFull: false,
    href: notificationHref({
      category: 'feedback',
      feedbackId: item.feedback.feedback_id,
    }),
  };
};
