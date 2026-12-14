import { isNil } from 'ramda';

import type { FixtureActor } from '../../e2e/fixtures/fixtureSchema';

/** 通知fixtureのcaseごとの期待値。テストの申告ではなく、この表で照合する。 */
type NotificationCaseDefinition = {
  /** variant ごとに操作する actor。 */
  operators: Readonly<Record<string, FixtureActor['kind']>>;
  /** created: fixture がシナリオとセッションを作る。rpc: セッションの ID だけを reserve し、RPC が作る。 */
  session: 'created' | 'rpc';
  /** セッションの参加者になる actor の組。 */
  participants: readonly FixtureActor['kind'][];
  /** fixture が作るフィードバック。投稿者は creator-only、投票は outsider、公式コメントは moderator。 */
  feedback: { vote: boolean; officialComment: boolean } | null;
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
  // 申請者が申請し、作成者に参加申請が届いた通知ができる。申請者の参加の行は Action が作る。
  'notifications-create-application-received': {
    operators: {
      'notify-creator': 'applicant',
      'notify-creator-on-reapply': 'applicant',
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
    operators: { 'notify-creator-on-withdrawal': 'confirmed-player' },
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
};

/** 表にある case の定義を返す。Object の既定の名前（constructor など）を case と取り違えない。 */
export const notificationCaseDefinition = (caseId: string) =>
  Object.hasOwn(NOTIFICATION_CASES, caseId)
    ? NOTIFICATION_CASES[caseId]
    : undefined;

/** case の定義から、variant を操作する actor を返す。 */
export const notificationOperator = (
  definition: NotificationCaseDefinition,
  variant: string,
) =>
  Object.entries(definition.operators).find(([name]) => name === variant)?.[1];

/** 通知fixtureのcase・variantに対応する実行主体を返す。 */
export const notificationIntegrationActor = (claim: {
  caseId: string;
  variant: string;
}) => {
  const definition = notificationCaseDefinition(claim.caseId);
  return isNil(definition)
    ? undefined
    : notificationOperator(definition, claim.variant);
};

export type { NotificationCaseDefinition };
