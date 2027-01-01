import { isNil } from 'ramda';

import { FeedbackStatuses, NotificationTypes } from '@/db/enum';
import {
  formatSessionDateLong,
  formatSessionTime,
  getConfirmedTimeBlocks,
  getFirstSessionSchedule,
  getNewlyConfirmedTimeBlocks,
} from '@/lib/sessionSchedule';

import type { Tables } from '@/db/types';

/** 文を組み立てるのに要る、通知の行と埋め込んだ対象。通知の画面と、プッシュ通知を送る Bot の両方が渡す。 */
type NotificationTextSource = Pick<
  Tables<'notifications'>,
  'type' | 'created_at' | 'feedback_status' | 'organizer_message'
> & {
  actor: Pick<Tables<'users'>, 'nickname'> | null;
  session:
    | (Pick<Tables<'game_sessions'>, 'schedule_phase'> & {
        schedule_blocks: Pick<
          Tables<'game_schedule_time_blocks'>,
          'start_at' | 'end_at'
        >[];
        scenario: Pick<Tables<'scenarios'>, 'name'> | null;
      })
    | null;
  feedback: Pick<Tables<'feedbacks'>, 'title'> | null;
  comment: Pick<Tables<'feedback_comments'>, 'content'> | null;
};

/** 種類の言葉（kind）、1行目（title）、2行目（detail）。 */
type NotificationText = { kind: string; title: string; detail: string | null };
type NotificationLines = Pick<NotificationText, 'title' | 'detail'>;
type Session = NonNullable<NotificationTextSource['session']>;
type NotificationType = NotificationTextSource['type'];

/** 参加していない人に届く通知の種類（招待された・外れた）。受け手がセッションを読めないことがある。 */
const NON_MEMBER_TYPES = [
  'SESSION_INVITED',
  'KEEPER_REPLACED',
  'APPLICATION_REJECTED',
  'PARTICIPANT_REMOVED',
] as const satisfies NotificationType[];
type NonMemberNotificationType = (typeof NON_MEMBER_TYPES)[number];

export const isNonMemberNotificationType = (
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
const actorName = (actor: NotificationTextSource['actor']) =>
  isNil(actor) ? '退会したユーザー' : `${actor.nickname}さん`;

/** いちばん早い日程を「12月5日（土） 13:00〜18:00」にする。日程が無ければ null */
export const formatFirstSchedule = (
  blocks: { startAt: string; endAt: string }[],
): string | null => {
  const schedule = getFirstSessionSchedule(blocks, null);
  if (isNil(schedule)) return null;
  const time = formatSessionTime(schedule);
  const date = formatSessionDateLong(schedule.date);
  return time === '' ? date : `${date} ${time}`;
};

/** 表示する時点で確定している日程のうち、通知のあとに始まるいちばん早いもの */
const confirmedSchedule = (
  session: Session,
  notifiedAt: string,
): string | null =>
  formatFirstSchedule(
    getNewlyConfirmedTimeBlocks(
      getConfirmedTimeBlocks(
        session.schedule_phase,
        session.schedule_blocks,
      ).map(({ start_at, end_at }) => ({ startAt: start_at, endAt: end_at })),
      notifiedAt,
    ),
  );

const sessionLines = (
  type: SessionNotificationType,
  {
    actor,
    created_at: createdAt,
    organizer_message: organizerMessage,
  }: NotificationTextSource,
  session: Session,
  sessionName: string,
): NotificationLines => {
  const name = `「${sessionName}」`;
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
  { actor, organizer_message: organizerMessage }: NotificationTextSource,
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

/** フィードバックの通知の文言。状態の変更で、変わった後の状態が読めなければ組み立てない（null）。 */
const feedbackLines = (
  item: NotificationTextSource,
  feedback: NonNullable<NotificationTextSource['feedback']>,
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
 * 通知1件の文を組み立てる。通知の画面と OS の通知で、同じ文にする（settings.push.content）。
 * セッションの名前は、読む人の権限で取り方が違うので、呼び出し側が渡す。
 * 対象（セッション・フィードバック）が読めない通知は組み立てない（null）。
 */
export const buildNotificationText = (
  item: NotificationTextSource,
  sessionName: string | null,
): NotificationText | null => {
  const { type, session, feedback } = item;
  const kind = NotificationTypes[type].label;
  if (isNonMemberNotificationType(type)) {
    return isNil(sessionName)
      ? null
      : { kind, ...nonMemberLines(type, sessionName, item) };
  }
  if (isSessionNotificationType(type)) {
    return isNil(session) || isNil(sessionName)
      ? null
      : { kind, ...sessionLines(type, item, session, sessionName) };
  }
  const lines = isNil(feedback) ? null : feedbackLines(item, feedback);
  return isNil(lines) ? null : { kind, ...lines };
};

export type { NotificationText, NotificationTextSource };
