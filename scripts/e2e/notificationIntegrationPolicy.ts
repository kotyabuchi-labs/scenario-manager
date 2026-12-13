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
