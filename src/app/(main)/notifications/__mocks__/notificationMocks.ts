import type { NotificationItem } from '../interface';

/** Story とテストで時刻の表示を固定するための「今」（日本時間 2026-12-14 12:00）。 */
export const notificationNow = new Date('2026-12-14T03:00:00Z');

const yuzu = { user_id: 'user-yuzu', nickname: 'ゆず', image: null };

// セッションの名前ごとの ID。移る先の URL を確かめやすいよう英字にする
const sessionIds = {
  夜明けのない図書館: 'session-library',
  深海卓: 'session-deepsea',
  廃線ラストトレイン卓: 'session-train',
} as const;

const session = (
  name: keyof typeof sessionIds,
  blocks: NonNullable<NotificationItem['session']>['schedule_blocks'] = [],
): NotificationItem['session'] => ({
  game_session_id: sessionIds[name],
  session_name: name,
  schedule_blocks: blocks,
});

const base: NotificationItem = {
  notification_id: '00000000-0000-4000-8000-000000000001',
  type: 'APPLICATION_RECEIVED',
  is_read: false,
  // 日本時間 2026-12-14 10:24
  created_at: '2026-12-14T01:24:00Z',
  feedback_status: null,
  actor: null,
  session: null,
  feedback: null,
  comment: null,
};

/** 種類ごとの通知の例。文言は要件定義書の criteria の例に合わせる。 */
export const notificationExamples = {
  applicationReceived: {
    ...base,
    type: 'APPLICATION_RECEIVED',
    actor: yuzu,
    session: session('夜明けのない図書館'),
  },
  applicationApproved: {
    ...base,
    type: 'APPLICATION_APPROVED',
    session: session('夜明けのない図書館'),
  },
  participantAdded: {
    ...base,
    type: 'PARTICIPANT_ADDED',
    session: session('夜明けのない図書館'),
  },
  participantWithdrawn: {
    ...base,
    type: 'PARTICIPANT_WITHDRAWN',
    actor: yuzu,
    session: session('夜明けのない図書館'),
  },
  scheduleRequestedOnApproval: {
    ...base,
    type: 'SCHEDULE_REQUESTED_ON_APPROVAL',
    session: session('深海卓'),
  },
  dateConfirmed: {
    ...base,
    type: 'DATE_CONFIRMED',
    // 日本時間 2026-12-05 13:00〜18:00 の枠
    session: session('廃線ラストトレイン卓', [
      {
        start_at: '2026-12-05T04:00:00+00:00',
        end_at: '2026-12-05T09:00:00+00:00',
      },
    ]),
  },
  sessionCancelled: {
    ...base,
    type: 'SESSION_CANCELLED',
    session: session('深海卓'),
  },
  characterSheetRequested: {
    ...base,
    type: 'CHARACTER_SHEET_REQUESTED',
    session: session('深海卓'),
  },
  actorDeleted: {
    ...base,
    type: 'APPLICATION_RECEIVED',
    actor: null,
    session: session('夜明けのない図書館'),
  },
  feedbackStatusChanged: {
    ...base,
    type: 'FEEDBACK_STATUS_CHANGED',
    feedback_status: 'IN_PROGRESS',
    feedback: {
      feedback_id: 'feedback-dark',
      title: 'ダークモードに対応してほしい',
    },
  },
  feedbackComment: {
    ...base,
    type: 'FEEDBACK_COMMENT',
    feedback: {
      feedback_id: 'feedback-filter',
      title: 'スマホで募集を絞り込みたい',
    },
    comment: {
      comment_id: 'comment-1',
      content: '次の更新で、募集一覧の絞り込みをスマホでも使えるようにします',
    },
  },
} satisfies Record<string, NotificationItem>;
