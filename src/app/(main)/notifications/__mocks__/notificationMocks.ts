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
  schedule_phase: blocks.length > 0 ? 'CONFIRMED' : 'ADJUSTING',
  schedule_blocks: blocks,
  scenario: { scenario_id: 'scenario-mountains', name: '狂気山脈' },
});

const base: NotificationItem = {
  notification_id: '00000000-0000-4000-8000-000000000001',
  type: 'APPLICATION_RECEIVED',
  is_read: false,
  // 日本時間 2026-12-14 10:24
  created_at: '2026-12-14T01:24:00Z',
  feedback_status: null,
  organizer_message: null,
  left_session_name: null,
  left_session_link_id: null,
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
  // URLを知っている人だけのセッションは、招待されても行を読めないので、名前と ID だけが返る
  sessionInvited: {
    ...base,
    type: 'SESSION_INVITED',
    actor: { user_id: 'user-aoi', nickname: 'あおい', image: null },
    left_session_name: '深海卓',
    left_session_link_id: 'session-link-only',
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
  keeperReplaced: {
    ...base,
    type: 'KEEPER_REPLACED',
    session: session('深海卓'),
    left_session_name: '深海卓',
  },
  // フォロワーのみのセッションから外れた人は、セッションの行を読めない
  keeperReplacedUnviewable: {
    ...base,
    type: 'KEEPER_REPLACED',
    left_session_name: '深海卓',
  },
  applicationRejected: {
    ...base,
    type: 'APPLICATION_REJECTED',
    session: session('深海卓'),
    left_session_name: '深海卓',
    organizer_message: '席が埋まったため、今回は見送らせてください',
  },
  applicationRejectedUnviewable: {
    ...base,
    type: 'APPLICATION_REJECTED',
    left_session_name: '深海卓',
  },
  participantRemoved: {
    ...base,
    type: 'PARTICIPANT_REMOVED',
    session: session('深海卓'),
    left_session_name: '深海卓',
    organizer_message: '連絡が取れないため、今回は席を空けさせてください',
  },
  participantRemovedUnviewable: {
    ...base,
    type: 'PARTICIPANT_REMOVED',
    left_session_name: '深海卓',
  },
  // URLを知っている人だけのセッションは、外れて行を読めなくなっても、URL を開けば見られる
  participantRemovedLinkOnly: {
    ...base,
    type: 'PARTICIPANT_REMOVED',
    left_session_name: '深海卓',
    left_session_link_id: 'session-link-only',
  },
  scheduleRequestedOnApproval: {
    ...base,
    type: 'SCHEDULE_REQUESTED_ON_APPROVAL',
    session: session('深海卓'),
  },
  scheduleRequestedOnReschedule: {
    ...base,
    type: 'SCHEDULE_REQUESTED_ON_RESCHEDULE',
    session: session('深海卓'),
    organizer_message:
      'GMの都合がつかなくなりました。来週以降で調整させてください',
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
  scenarioDecided: {
    ...base,
    type: 'SCENARIO_DECIDED',
    session: session('深海卓'),
  },
  videoRegistered: {
    ...base,
    type: 'VIDEO_REGISTERED',
    actor: { user_id: 'user-akane', nickname: 'あかね', image: null },
    session: session('深海卓'),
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

/**
 * 並びとまとまりを確かめるための通知。index ごとに「卓{index}」のセッションの承認の通知を作る。
 * 文言は「「卓{index}」への参加が承認されました」になる。
 */
export const makeApprovedNotification = (
  index: number,
  createdAt: string,
  overrides: Partial<NotificationItem> = {},
): NotificationItem => ({
  ...base,
  notification_id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  type: 'APPLICATION_APPROVED',
  is_read: true,
  created_at: createdAt,
  session: {
    game_session_id: `session-${index}`,
    session_name: `卓${index}`,
    schedule_phase: 'ADJUSTING',
    schedule_blocks: [],
    scenario: null,
  },
  ...overrides,
});

/** notificationNow（日本時間 2026-12-14 12:00）から見た、日ごとのまとまりを確かめる通知。わざと順を崩して並べる。 */
export const groupedNotifications = [
  // 日本時間 12-13 21:40（昨日）
  makeApprovedNotification(3, '2026-12-13T12:40:00Z'),
  // 日本時間 12-14 10:24（今日）
  makeApprovedNotification(1, '2026-12-14T01:24:00Z', { is_read: false }),
  // 日本時間 12-07 23:00（7日前 → それより前）
  makeApprovedNotification(5, '2026-12-07T14:00:00Z'),
  // 日本時間 12-14 09:02（今日）
  makeApprovedNotification(2, '2026-12-14T00:02:00Z'),
  // 日本時間 12-08 08:00（6日前 → 今週）
  makeApprovedNotification(4, '2026-12-07T23:00:00Z'),
];

/** 31件の通知。1件目がいちばん新しく、1分ずつ古くなる。 */
export const manyNotifications = Array.from({ length: 31 }, (_, offset) =>
  makeApprovedNotification(
    offset + 1,
    new Date(notificationNow.getTime() - (offset + 1) * 60_000).toISOString(),
  ),
);

/** 絞り込みを確かめるための通知。セッションとフィードバックに、未読と既読を1件ずつ持つ。新しい順に並べてある。 */
const filterNotification = (
  example: NotificationItem,
  index: number,
  isRead: boolean,
): NotificationItem => ({
  ...example,
  notification_id: `00000000-0000-4000-8000-1${String(index).padStart(11, '0')}`,
  is_read: isRead,
  created_at: new Date(
    notificationNow.getTime() - index * 60_000,
  ).toISOString(),
});

export const filterNotifications = [
  // セッションの未読: ゆずさんが「夜明けのない図書館」に参加を申請しました
  filterNotification(notificationExamples.applicationReceived, 1, false),
  // セッションの既読: 「夜明けのない図書館」への参加が承認されました
  filterNotification(notificationExamples.applicationApproved, 2, true),
  // フィードバックの未読: 「スマホで募集を絞り込みたい」に運営がコメントしました
  filterNotification(notificationExamples.feedbackComment, 3, false),
  // フィードバックの既読: 「ダークモードに対応してほしい」が対応中になりました
  filterNotification(notificationExamples.feedbackStatusChanged, 4, true),
];
