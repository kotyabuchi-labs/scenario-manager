import { isNil } from 'ramda';

import type { FixtureActor } from '../../e2e/fixtures/fixtureSchema';
import type { ActorRole } from '../../e2e/ledger/schema';

/** 台帳の execution の actorBindings と同じ形の、役割と actor の組。 */
type NotificationActorBinding = {
  readonly role: ActorRole;
  readonly actor: FixtureActor['kind'];
};

/** 通知fixtureのcaseごとの期待値。テストの申告ではなく、この表で照合する。 */
type NotificationCaseDefinition = {
  /**
   * variant ごとに操作する actor。1人なら actor の種類だけを書く（役割は operator）。
   * テストの中でほかの利用者も操作する variant は、operator を含む役割と actor の組を書く。
   */
  operators: Readonly<
    Record<string, FixtureActor['kind'] | readonly NotificationActorBinding[]>
  >;
  /** created: fixture がシナリオとセッションを作る。rpc: セッションの ID だけを reserve し、RPC が作る。 */
  session: 'created' | 'rpc';
  /** セッションの参加者になる actor の組。 */
  participants: readonly FixtureActor['kind'][];
  /**
   * case が終わったときに残るフィードバック。投稿者は creator-only、投票は outsider、公式コメントは moderator。
   * element は、画面から選んだ要素が付いた投稿か。
   */
  feedback: {
    vote: boolean;
    officialComment: boolean;
    element?: boolean;
  } | null;
  /** 運営が状態を変え、状態の履歴ができてよいか。 */
  statusHistory: boolean;
};

/** ログインする actor の組。全 case で同じ。 */
export const NOTIFICATION_USER_KINDS = [
  'creator-only',
  'keeper-only',
  'applicant',
  'confirmed-player',
  'outsider',
  'moderator',
] as const satisfies readonly FixtureActor['kind'][];

/** キャラシの登録を促す case のセッション。作成者・GM・確定したプレイヤー・申請中の人が参加する。 */
const REMIND_SESSION = {
  session: 'created',
  participants: [
    'creator-only',
    'keeper-only',
    'confirmed-player',
    'applicant',
  ],
  feedback: null,
  statusHistory: false,
} as const satisfies Omit<NotificationCaseDefinition, 'operators'>;

/** セッションの中身に触れない case（DM通知の設定、公開しない列、通知の削除）のセッション。 */
const USER_ROW_SESSION = {
  session: 'created',
  participants: ['creator-only', 'keeper-only', 'confirmed-player'],
  feedback: null,
  statusHistory: false,
} as const satisfies Omit<NotificationCaseDefinition, 'operators'>;

/** フィードバックの作成と要素の case のセッション。投稿は Action・RPC か fixture が作る。 */
const FEEDBACK_SESSION = {
  session: 'created',
  participants: ['creator-only', 'keeper-only', 'confirmed-player'],
  statusHistory: false,
} as const satisfies Omit<NotificationCaseDefinition, 'operators' | 'feedback'>;

// 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。通知のcaseを足す Step で行を足す。
export const NOTIFICATION_CASES: Readonly<
  Record<string, NotificationCaseDefinition>
> = {
  // セッション作成の RPC。fixture は ID を reserve し、作成者と招待した承認済み参加者の行を RPC が作る。
  'session-create-rpc': {
    operators: { 'creator-only': 'creator-only' },
    session: 'rpc',
    participants: ['creator-only', 'confirmed-player'],
    feedback: null,
    statusHistory: false,
  },
  'session-create-rpc-deny': {
    operators: { anonymous: 'anonymous', 'actor-mismatch': 'keeper-only' },
    session: 'rpc',
    participants: ['creator-only', 'confirmed-player'],
    feedback: null,
    statusHistory: false,
  },
  'session-create-rpc-atomic': {
    operators: { 'duplicate-invited': 'creator-only' },
    session: 'rpc',
    participants: ['creator-only', 'confirmed-player'],
    feedback: null,
    statusHistory: false,
  },
  // 作成者がプレイヤーになり、キーパーと承認済み参加者の2人を GM として招待する。
  'session-create-invited-keeper': {
    operators: { 'invited-keepers': 'creator-only' },
    session: 'rpc',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: null,
    statusHistory: false,
  },
  // 作成者でない GM が辞退する。GM の枠で申請中の人の行は fixture が作る。
  'session-keeper-withdrawal': {
    operators: { 'keeper-vacates': 'keeper-only' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  // 申請者が申請し、作成者に参加申請が届いた通知ができる。申請者の参加の行は Action が作る。
  'notifications-create-application-received': {
    operators: {
      'notify-creator': 'applicant',
      'notify-creator-on-reapply': 'applicant',
      'notify-creator-keeper-once': 'applicant',
    },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  // 作成者が fixture の申請者を承認する。日程の状態で通知の種類が分かれる（確定した日程の枠は fixture が作る）。
  'notifications-create-application-approved': {
    operators: { 'schedule-confirmed': 'creator-only' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  'notifications-create-schedule-requested-on-approval': {
    operators: { 'schedule-adjusting': 'creator-only' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  // 作成者が承認済み参加者を招待してセッションを作り、招待された人に通知ができる。
  'notifications-create-participant-added': {
    operators: { 'invited-player': 'creator-only' },
    session: 'rpc',
    participants: ['creator-only', 'confirmed-player'],
    feedback: null,
    statusHistory: false,
  },
  // 確定した参加者が辞退し、作成者に辞退の通知ができる。
  'notifications-create-participant-withdrawn': {
    operators: {
      'notify-creator-on-withdrawal': 'confirmed-player',
      'no-self-notice-on-keeper-withdrawal': 'keeper-only',
    },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: null,
    statusHistory: false,
  },
  // 日程の確定と組み直し。fixture は準備中の卓で、申請中の人の行も作る。
  'notifications-create-date-confirmed': {
    operators: {
      'notify-on-confirm': 'creator-only',
      'notify-on-change': 'creator-only',
    },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  // 中止の Action と、状態の変更の Action での中止。申請中の人にも届く。
  'notifications-create-session-cancelled': {
    operators: { 'notify-on-cancel': 'creator-only' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  'notifications-create-session-cancelled-by-phase': {
    operators: { 'notify-on-phase-cancel': 'keeper-only' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  // フィードバックの状態の変更。fixture は新規の投稿を作り、状態を変えるのは運営だけ。
  'feedback-status-update': {
    operators: { moderator: 'moderator' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'feedback-status-update-deny': {
    operators: {
      anonymous: 'anonymous',
      'creator-only': 'creator-only',
      outsider: 'outsider',
    },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-status-update-invalid': {
    operators: { 'unknown-status': 'moderator' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  // フィードバックのコメントの作成。コメントの行は Action が作り、後始末が投稿の子として集める。
  'feedback-comment-create': {
    operators: { outsider: 'outsider', moderator: 'moderator' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-comment-create-deny': {
    operators: { anonymous: 'anonymous' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-comment-create-invalid': {
    operators: { blank: 'outsider', 'too-long': 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  // フィードバックの作成と、要素の読み書きの権限。
  'feedback-create-all-or-nothing': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-create-element-text-limits': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-create-element-image-limits': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-create-app-version': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-create-app-version-format': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-create-defaults': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-create-invalid': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-create-direct': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-create-limit': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-create-duplicate': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-create-deny': {
    operators: { anonymous: 'anonymous' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-elements-read': {
    operators: {
      anonymous: 'anonymous',
      'creator-only': 'creator-only',
      outsider: 'outsider',
      moderator: 'moderator',
    },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-elements-write-deny': {
    operators: {
      anonymous: 'anonymous',
      outsider: 'outsider',
      moderator: 'moderator',
    },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-elements-one-per-post': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-create-rpc': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-create-rpc-deny': {
    operators: { anonymous: 'anonymous' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-create-rpc-shared-screenshot': {
    operators: {
      outsider: [
        { role: 'operator', actor: 'outsider' },
        { role: 'co-operator', actor: 'creator-only' },
      ],
    },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  // フィードバックの削除。fixture は投稿者の投稿を作る（受付中でない投稿は variant で状態を変えて作る）。
  'feedback-delete': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-delete-deny': {
    operators: {
      anonymous: 'anonymous',
      outsider: 'outsider',
      moderator: 'moderator',
      'not-new': 'creator-only',
    },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-delete-invalid': {
    operators: { 'malformed-id': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  // 状態の履歴の件数と、運営以外が表を直接書き換えたときの拒否。
  'feedback-status-history': {
    operators: { history: 'moderator' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'feedback-status-direct-deny': {
    operators: {
      'creator-only': 'creator-only',
      outsider: 'outsider',
      triaged: 'creator-only',
    },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  // コメント数と、運営以外が運営のコメントを直接作ったときの拒否。
  'feedback-comment-count': {
    operators: { count: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-comment-official-deny': {
    operators: { 'creator-only': 'creator-only', outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  // 票・公式のコメント・履歴のある投稿の削除。履歴は、準備で運営が状態を変えて戻したときにできる。
  'feedback-delete-children': {
    operators: { 'delete-with-children': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: true },
    statusHistory: true,
  },
  // 投票。fixture は outsider の票を作る。ほかの利用者の票は、終わるまでに消える。
  'feedback-vote-toggle': {
    operators: { applicant: 'applicant' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  'feedback-vote-deny': {
    operators: { anonymous: 'anonymous' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  'feedback-vote-invalid': {
    operators: { applicant: 'applicant' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  'feedback-vote-others': {
    operators: { applicant: 'applicant' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  'feedback-vote-single': {
    operators: { outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  // 投稿の読み取りの範囲。状態を変えてから読むので、履歴ができる。
  'feedback-reads-guest-deny': {
    operators: { anonymous: 'anonymous' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: true },
    statusHistory: true,
  },
  'feedback-moderation-info-private': {
    operators: { 'creator-only': 'creator-only', outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: true },
    statusHistory: true,
  },
  'feedback-moderation-info-read': {
    operators: { moderator: 'moderator' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: true },
    statusHistory: true,
  },
  'feedback-vote-closed': {
    operators: { applicant: 'applicant', outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: true,
  },
  'feedback-vote-user-deleted': {
    operators: { applicant: 'applicant' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: true,
  },
  // 画像と要素の付いた投稿の削除と、要素の画像の取得。投稿は Action が作る。
  'feedback-delete-images': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  // 使われていない画像の確認。画像つきの投稿を1件残したまま、Bot が管理用の接続で読む
  'feedback-image-unused': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-delete-image-failed': {
    operators: { 'creator-only': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-moderator-delete': {
    operators: { moderator: 'moderator' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-moderator-delete-deny': {
    operators: {
      anonymous: 'anonymous',
      'creator-only': 'creator-only',
      outsider: 'outsider',
    },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-moderator-delete-direct': {
    operators: { moderator: 'moderator' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-moderator-delete-reason': {
    operators: { moderator: 'moderator' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-deletion-log-access': {
    operators: {
      anonymous: 'anonymous',
      'creator-only': 'creator-only',
      outsider: 'outsider',
      moderator: 'moderator',
    },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false },
  },
  'feedback-deletion-log-retention': {
    operators: { moderator: 'moderator' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-deletion-log-user-removed': {
    operators: { moderator: 'moderator' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-element-image': {
    operators: {
      anonymous: 'anonymous',
      'creator-only': 'creator-only',
      outsider: 'outsider',
    },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-element-image-moderator': {
    operators: { moderator: 'moderator' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-screenshot-login': {
    operators: { anonymous: 'anonymous' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-screenshot-member': {
    operators: { outsider: 'outsider' },
    ...FEEDBACK_SESSION,
    feedback: { vote: false, officialComment: false, element: true },
  },
  'feedback-screenshot-unreferenced': {
    operators: { unreferenced: 'outsider' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-screenshot-deleted': {
    operators: { 'deleted-post': 'creator-only' },
    ...FEEDBACK_SESSION,
    feedback: null,
  },
  'feedback-comment-limit': {
    operators: { outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-vote-count-direct': {
    operators: {
      applicant: 'applicant',
      'creator-only': 'creator-only',
      moderator: 'moderator',
    },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  'feedback-edit-save': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'feedback-edit-deny': {
    operators: {
      anonymous: 'anonymous',
      outsider: 'outsider',
      moderator: 'moderator',
      closed: 'creator-only',
    },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-edit-invalid': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-edit-direct-closed': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  'feedback-edit-direct-others': {
    operators: { moderator: 'moderator', outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: false,
  },
  // フィードバックの通知。投票した人（outsider）がいる投稿で、投稿者にだけ通知ができることを確かめる。
  'notifications-create-feedback-status-changed': {
    operators: { 'notify-on-status': 'moderator' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: true,
  },
  'notifications-create-feedback-official-comment': {
    operators: { 'notify-on-official-comment': 'moderator' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  'notifications-create-no-notice-on-unofficial-comment': {
    operators: { 'no-notice-on-unofficial-comment': 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: true, officialComment: false },
    statusHistory: false,
  },
  // 投稿の削除で通知も消える。準備で運営が状態を変えて戻し、公式のコメントを書く。
  'notifications-lifecycle-feedback-deleted': {
    operators: { 'delete-with-notices': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  // 対象のセッション・コメントが消えると通知も消える。準備で参加者が辞退し、運営が状態を変えて公式のコメントを書く。
  'notifications-lifecycle-target-deleted': {
    operators: {
      'session-deleted': 'creator-only',
      'comment-deleted': 'creator-only',
    },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  // 受け手の利用者が消えると、その人あての通知も消える。
  'notifications-lifecycle-recipient-deleted': {
    operators: { 'recipient-deleted': 'outsider' },
    ...USER_ROW_SESSION,
  },
  // 作られてから180日を過ぎた通知を消す。
  'notifications-lifecycle-retention': {
    operators: { 'expired-only': 'outsider' },
    ...USER_ROW_SESSION,
  },
  // 通知の要約の読み出し。準備で運営が状態を変え、投稿者あての通知を1件作る。
  'notifications-summary-read': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-summary-read-deny': {
    operators: { anonymous: 'anonymous', outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  // 通知を既読にする。準備で運営が状態を変え、投稿者あての通知を作る。
  'notifications-mark-read': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-mark-read-deny': {
    operators: { anonymous: 'anonymous', outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-mark-read-invalid': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  // OS の通知から開く。準備で運営が状態を変え、投稿者あての通知を作る。
  'notifications-open': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-open-deny': {
    operators: { anonymous: 'anonymous', outsider: 'outsider' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-open-invalid': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  // 申請者の申請と作成者の承認で、作成者と申請者にセッションの通知も作る。申請者の参加の行は Action が作る。
  'notifications-mark-all-read': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-mark-all-read-deny': {
    operators: { anonymous: 'anonymous' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-mark-all-read-invalid': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  'notifications-no-direct-write': {
    operators: { 'creator-only': 'creator-only' },
    session: 'created',
    participants: ['creator-only', 'keeper-only', 'confirmed-player'],
    feedback: { vote: false, officialComment: false },
    statusHistory: true,
  },
  // 承認前の申請を取り下げる・辞退する。どちらも通知を作らない（申請者の行は fixture が作る）。
  'notifications-create-no-notice-on-cancel': {
    operators: { 'no-notice-on-cancel': 'applicant' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  'notifications-create-no-notice-on-pending-withdrawal': {
    operators: { 'no-notice-on-pending-withdrawal': 'applicant' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  // 作成者が承認済み参加者を招待して作る。作成者自身の行からは本人あての通知を作らない。
  'notifications-create-no-self-notice': {
    operators: { 'no-self-notice': 'creator-only' },
    session: 'rpc',
    participants: ['creator-only', 'confirmed-player'],
    feedback: null,
    statusHistory: false,
  },
  // 申請者が申請し、作成者の通知が未読で始まる。申請者の参加の行は Action が作る。
  'notifications-create-unread-on-create': {
    operators: { 'unread-on-create': 'applicant' },
    session: 'created',
    participants: [
      'creator-only',
      'keeper-only',
      'confirmed-player',
      'applicant',
    ],
    feedback: null,
    statusHistory: false,
  },
  // キャラシの登録を促す（RPC request_character_sheets と requestCharacterSheetsAction）。
  // 確定したプレイヤーにだけ依頼の通知ができ、申請中の人には作らないことも確かめるので、申請者も参加者に入れる
  'notifications-create-character-sheet-requested': {
    operators: { 'creator-only': 'creator-only', 'keeper-only': 'keeper-only' },
    ...REMIND_SESSION,
  },
  'notifications-remind-deny': {
    operators: {
      anonymous: 'anonymous',
      outsider: 'outsider',
      'confirmed-player': 'confirmed-player',
    },
    ...REMIND_SESSION,
  },
  'notifications-remind-rpc-deny': {
    operators: {
      anonymous: 'anonymous',
      outsider: 'outsider',
      'confirmed-player': 'confirmed-player',
    },
    ...REMIND_SESSION,
  },
  'notifications-remind-invalid': {
    operators: { 'invalid-session-id': 'creator-only' },
    ...REMIND_SESSION,
  },
  // 作成者が促したあと、GM が同じ日に促す
  'notifications-remind-once-per-day': {
    operators: {
      'creator-then-keeper': [
        { role: 'operator', actor: 'creator-only' },
        { role: 'co-operator', actor: 'keeper-only' },
      ],
    },
    ...REMIND_SESSION,
  },
  // 作成者が促したあと、1回目の通知の作成日時を日本時間の今日と昨日に動かして促し直す
  'notifications-remind-day-boundary': {
    operators: { 'creator-only': 'creator-only' },
    ...REMIND_SESSION,
  },
  // 作成者と GM が同時に RPC を呼ぶ
  'notifications-remind-concurrent': {
    operators: {
      'creator-and-keeper': [
        { role: 'operator', actor: 'creator-only' },
        { role: 'co-operator', actor: 'keeper-only' },
      ],
    },
    ...REMIND_SESSION,
  },
  // 利用者の公開しない列。セッションの参加者からの埋め込みも確かめる
  'users-private-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'users-private-own-only': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'users-private-others-deny': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  // 最終ログインの記録。セッションは使わない
  'users-login-record': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'users-login-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'users-login-unregistered': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  // Discord DM通知の設定。セッションは使わないが、fixture の既定の参加者のまま作る
  'settings-dm-save': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-own-only': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-invalid': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-atomic': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-kind-save': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-kind-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-kind-own-only': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'settings-dm-kind-invalid': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  // プッシュ通知の届け先。セッションは使わない
  'settings-push-save': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'settings-push-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'settings-push-own-only': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'settings-push-one-owner': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'settings-push-invalid': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'settings-push-kind-save': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'settings-push-kind-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'settings-push-kind-own-only': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'settings-push-kind-invalid': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  // プロフィールの更新と初回の登録。登録の case は利用者の行を消し、終わりに戻す
  'profile-update-persists': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'profile-update-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'profile-update-unregistered-deny': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'profile-update-direct-deny': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'profile-user-name-unique': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'profile-input-rules': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'signup-input-rules': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'signup-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'signup-persists': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'signup-atomic': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'signup-user-name-check': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'signup-own-account': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'signup-leave-frees-account': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
  },
  'signup-leave-registered-deny': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
  },
  'signup-leave-guest-deny': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  // 画面からの退会。本人が自分のトークンで呼ぶ
  'settings-withdrawal-personal-data': {
    operators: { outsider: 'outsider' },
    ...USER_ROW_SESSION,
    feedback: { vote: true, officialComment: false },
  },
  'settings-withdrawal-feedback-kept': {
    operators: { 'creator-only': 'creator-only' },
    ...USER_ROW_SESSION,
    feedback: { vote: false, officialComment: true },
  },
  'settings-withdrawal-atomic': {
    operators: { 'confirmed-player': 'confirmed-player' },
    ...USER_ROW_SESSION,
  },
  'settings-withdrawal-rejoin': {
    operators: { 'confirmed-player': 'confirmed-player' },
    ...USER_ROW_SESSION,
  },
  'settings-withdrawal-receipt': {
    operators: { anonymous: 'anonymous' },
    ...USER_ROW_SESSION,
  },
  'settings-withdrawal-discord-stops': {
    operators: { 'confirmed-player': 'confirmed-player' },
    ...USER_ROW_SESSION,
  },
  // Discord Bot の通知とチャンネル作成。Bot は GM のセッションを、管理用の接続で読み書きする
  'discord-channel-recovery': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-channel-access': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-channel-session-template': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-channel-create-checks': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-channel-create-survives': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  // アプリからのチャンネルの作成。主催者は GM
  'session-channel-create-guilds': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'session-channel-create-created': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'session-channel-create-guild-denied': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'session-channel-create-once': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'session-channel-create-denied': {
    operators: {
      anonymous: 'anonymous',
      'confirmed-player': 'confirmed-player',
      outsider: 'outsider',
    },
    ...USER_ROW_SESSION,
  },
  'discord-channel-deletion-follow-up': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-channel-requested-deletion': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-notification-prerequisite': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-delivery-record': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-dm-opt-in': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-dm-kind-opt-out': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  // プッシュ通知の送信。受け手は GM で、Bot が管理用の接続で送る
  'push-delivery-once': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'push-delivery-gone': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'push-delivery-kinds': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
    feedback: { vote: false, officialComment: true },
  },
  'push-reminder-start': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'push-reminder-schedule': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'push-delivery-enqueue-failure': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  'discord-dm-unlinked': {
    operators: { 'keeper-only': 'keeper-only' },
    ...USER_ROW_SESSION,
  },
  // 登録済みで未回答の利用者の、DM通知の確認への回答
  'dm-answer-save': {
    operators: {
      'accept-and-decline': [
        { role: 'operator', actor: 'creator-only' },
        { role: 'co-operator', actor: 'outsider' },
      ],
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-concurrent': {
    operators: {
      'several-tabs': 'creator-only',
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-account-switch': {
    operators: {
      'switched-account': [
        { role: 'operator', actor: 'outsider' },
        { role: 'co-operator', actor: 'creator-only' },
      ],
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-guest-deny': {
    operators: {
      anonymous: 'anonymous',
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-unregistered-deny': {
    operators: {
      unregistered: 'creator-only',
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-own-only': {
    operators: {
      outsider: 'outsider',
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-invalid': {
    operators: {
      'not-boolean': 'creator-only',
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-atomic': {
    operators: {
      'null-answer': 'creator-only',
    },
    ...USER_ROW_SESSION,
  },
  'dm-answer-unavailable': {
    operators: {
      'auth-outage': 'creator-only',
      'lookup-outage': 'creator-only',
    },
    ...USER_ROW_SESSION,
  },
  // プレイヤーがキャラシを登録済みで始め、外したあとにもう一度促す
  'notifications-remind-no-targets': {
    operators: {
      'registered-sheet': [
        { role: 'operator', actor: 'creator-only' },
        { role: 'co-operator', actor: 'confirmed-player' },
      ],
    },
    ...REMIND_SESSION,
  },
};

/** 表にある case の定義を返す。Object の既定の名前（constructor など）を case と取り違えない。 */
export const notificationCaseDefinition = (caseId: string) =>
  Object.hasOwn(NOTIFICATION_CASES, caseId)
    ? NOTIFICATION_CASES[caseId]
    : undefined;

/** case の定義から、variant の役割と actor の組を返す。台帳の execution の actorBindings と比べる。 */
export const notificationBindings = (
  definition: NotificationCaseDefinition,
  variant: string,
): readonly NotificationActorBinding[] | undefined => {
  const value = Object.entries(definition.operators).find(
    ([name]) => name === variant,
  )?.[1];
  if (isNil(value)) return undefined;
  return typeof value === 'string'
    ? [{ role: 'operator', actor: value }]
    : value;
};

/** 通知fixtureのcase・variantに対応する、役割と actor の組を返す。 */
export const notificationIntegrationBindings = (claim: {
  caseId: string;
  variant: string;
}) => {
  const definition = notificationCaseDefinition(claim.caseId);
  return isNil(definition)
    ? undefined
    : notificationBindings(definition, claim.variant);
};

export type { NotificationActorBinding, NotificationCaseDefinition };
