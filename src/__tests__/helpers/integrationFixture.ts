import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { expect } from 'vitest';

import {
  createApplicationActors,
  createCaseActors,
  createNotificationActors,
} from '../../../e2e/fixtures/actors';
import { assertActorIdentity } from '../../../e2e/fixtures/authState';
import { cleanupFixture } from '../../../e2e/fixtures/fixtureCleanup';
import { createFixtureJournal } from '../../../e2e/fixtures/fixtureManifest';
import { createNotificationFixture } from '../../../e2e/fixtures/notification';
import { createScenarioSearchFixture } from '../../../e2e/fixtures/scenarioSearch';
import { createSessionApplicationFixture } from '../../../e2e/fixtures/sessionApplication';
import { createSessionFixture } from '../../../e2e/fixtures/sessions';
import { readEnvironmentCredentials } from '../../../scripts/e2e/environmentCredentials';
import { integrationAttemptMetaSchema } from '../../../scripts/e2e/integrationSchema';
import { beginIntegrationEvidence } from './integrationEvidence';
import { withIntegrationRequest } from './integrationRequest';

import type { TestContext } from 'vitest';
import type { AvailabilityTimeBlockInput } from '@/app/(main)/sessions/[id]/schedule/availability/interface';
import type { Database } from '@/db/types';
import type {
  ApplicationActors,
  CaseActors,
  NotificationActors,
} from '../../../e2e/fixtures/actors';
import type { FixtureJournal } from '../../../e2e/fixtures/fixtureManifest';
import type { ActorRole } from '../../../e2e/ledger/schema';
import type { FixtureConnection } from '../../../scripts/e2e/environmentCredentials';
import type { IntegrationAttemptMeta } from '../../../scripts/e2e/integrationSchema';

/** 稼働中の専用leaseから読み取り、共有環境へのfallbackを拒否する。 */
export const readIntegrationConnection = () => {
  const file = process.env.SCENARIO_E2E_CREDENTIALS;
  if (isNil(file))
    throw new Error('専用integration runnerから実行してください');
  return readEnvironmentCredentials(process.cwd(), file);
};

/** 利用者の権限を通さずに専用 DB を読み書きする、管理用の接続。 */
export const createIntegrationAdminClient = () => {
  const connection = readIntegrationConnection();
  return createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
};

/** DB の定期処理が呼ぶ関数を、時刻を待たずに動かす。いつ動かすかは environmentCatalog が確かめる。 */
export const runScheduledFunction = async (
  name: 'purge_expired_notifications' | 'start_due_sessions',
) => {
  const { manifest, serviceRoleKey } = readIntegrationConnection();
  // 内部の関数なので生成した型には無い
  const { error } = await createClient(manifest.apiUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).rpc(name);
  expect(error).toBeNull();
};

/**
 * セッションの通知の作成日時を書き換える。日付で数える制限の境目を確かめるために使う。
 * 利用者には作成日時を変える権限が無いので、管理用の接続で RLS を通さずに書き換える。
 */
export const setSessionNotificationsCreatedAt = async (
  sessionId: string,
  type: Database['public']['Enums']['notification_type'],
  createdAt: Date,
) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('notifications')
    .update({ created_at: createdAt.toISOString() })
    .eq('session_id', sessionId)
    .eq('type', type)
    .select('notification_id');
  if (!isNil(error)) throw error;
  if (isNil(data) || data.length === 0)
    throw new Error('作成日時を書き換える通知がありません');
};

/** 操作の間に同じログインで作られた行を消し、fixture が作った行に戻す。 */
const restoreUserRow = async (
  row: Database['public']['Tables']['users']['Row'],
) => {
  const admin = createIntegrationAdminClient();
  const cleared = await admin
    .from('users')
    .delete()
    .eq('auth_user_id', row.auth_user_id);
  if (!isNil(cleared.error)) throw cleared.error;
  const { error } = await admin.from('users').insert(row);
  if (!isNil(error)) throw error;
};

/**
 * 利用者の行だけを消した状態で操作し、終わったら fixture が作った行に戻す。
 */
export const withUserRowRemoved = async (
  userId: string,
  operation: () => Promise<void>,
) => {
  const admin = createIntegrationAdminClient();
  const removed = await admin
    .from('users')
    .delete()
    .eq('user_id', userId)
    .select('*')
    .single();
  const row = removed.data;
  if (isNil(row)) throw removed.error;
  try {
    await operation();
  } finally {
    await restoreUserRow(row);
  }
};

/** 利用者JWTで親・子の全保存値を読み、拒否前後の正確な同値を確認できるようにする。 */
export const readIntegrationSchedule = async (
  client: CaseActors['creator-only']['client'],
  sessionId: string,
) => {
  const [session, blocks] = await Promise.all([
    client
      .from('game_sessions')
      .select('*')
      .eq('game_session_id', sessionId)
      .single(),
    client
      .from('game_schedule_time_blocks')
      .select('*')
      .eq('session_id', sessionId)
      .order('block_order'),
  ]);
  if (
    !isNil(session.error) ||
    isNil(session.data) ||
    !isNil(blocks.error) ||
    isNil(blocks.data)
  )
    throw new Error('利用者JWTによる保存状態の観測に失敗しました');
  return { session: session.data, blocks: blocks.data };
};

/** RPCの実引数を生成する。申告actorは呼出clientとは独立して渡す。 */
export const scheduleRpcArguments = (
  sessionId: string,
  claimedActor: string,
  blocks: readonly AvailabilityTimeBlockInput[],
) => {
  const first = blocks[0];
  if (isNil(first)) throw new Error('RPC準備には最低1枠必要です');
  return {
    p_session_id: sessionId,
    p_actor_user_id: claimedActor,
    p_schedule_date: first.startAt,
    p_time_blocks: blocks.map((block, index) => ({
      gameScheduleTimeBlockId: ulid(),
      ...block,
      blockOrder: index + 1,
    })),
  };
};

/** RPC/Actionが保存した日時・順序・作成者・親状態を全件照合する。 */
export const expectIntegrationSchedule = (
  state: Awaited<ReturnType<typeof readIntegrationSchedule>>,
  expected: readonly AvailabilityTimeBlockInput[],
  createdBy: string,
) => {
  const rawDate = state.session.schedule_date;
  const scheduleDate = isNil(rawDate)
    ? null
    : new Date(
        /(?:Z|[+-]\d{2}:\d{2})$/.test(rawDate) ? rawDate : `${rawDate}Z`,
      ).toISOString();
  expect(state.session).toMatchObject({
    session_phase: 'PREPARATION',
    schedule_phase: 'CONFIRMED',
  });
  expect(scheduleDate).toBe(expected[0]?.startAt);
  expect(
    state.blocks.map((block) => ({
      startAt: new Date(block.start_at).toISOString(),
      endAt: new Date(block.end_at).toISOString(),
      order: block.block_order,
      createdBy: block.created_by,
      sessionId: block.session_id,
    })),
  ).toEqual(
    expected.map((block, index) => ({
      ...block,
      order: index + 1,
      createdBy,
      sessionId: state.session.game_session_id,
    })),
  );
};

const createRuntimeFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  options: Parameters<typeof createSessionFixture>[3],
  evidence: IntegrationAttemptMeta,
) => {
  const actors = await createCaseActors(connection, journal);
  evidence.actors = Object.values(actors).map((actor) => actor.identity);
  const session = await createSessionFixture(
    connection,
    journal,
    actors,
    options,
  );
  const snapshot = () =>
    readIntegrationSchedule(actors['creator-only'].client, session.sessionId);
  await snapshot();
  return { actors, session, journal, snapshot };
};

type IntegrationFixture = Awaited<ReturnType<typeof createRuntimeFixture>>;

const createApplicationRuntimeFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  options: Parameters<typeof createSessionApplicationFixture>[3],
  evidence: IntegrationAttemptMeta,
) => {
  const actors = await createApplicationActors(connection, journal);
  evidence.actors = Object.values(actors).map((actor) => actor.identity);
  const session = await createSessionApplicationFixture(
    connection,
    journal,
    actors,
    options,
  );
  const snapshot = (
    kind: Exclude<keyof ApplicationActors, 'anonymous'> = 'creator-only',
  ) =>
    withIntegrationRequest(actors[kind], journal.ownerTag, async () => {
      const { createClient } = await import('@/lib/supabase/server');
      const client = await createClient();
      const [parent, participants] = await Promise.all([
        client
          .from('game_sessions')
          .select('*')
          .eq('game_session_id', session.sessionId)
          .single(),
        client
          .from('session_participants')
          .select('*')
          .eq('session_id', session.sessionId)
          .order('user_id'),
      ]);
      if (
        !isNil(parent.error) ||
        isNil(parent.data) ||
        !isNil(participants.error) ||
        isNil(participants.data)
      )
        throw new Error('利用者JWTによる申請状態の観測に失敗しました');
      return { session: parent.data, participants: participants.data };
    });

  const initial = await snapshot();
  expect(initial.session).toMatchObject({
    game_session_id: session.sessionId,
    scenario_id: session.scenarioId,
    created_by_id: session.creatorId,
    visibility: 'PUBLIC',
    session_phase: 'RECRUITING',
    remaining_seat_count: session.remainingSeatCount,
  });
  expect(initial.session.remaining_seat_count).toBeGreaterThan(0);
  const expected = [
    {
      user_id: session.creatorId,
      participant_type: 'SPECTATOR',
      participant_status: 'CONFIRMED',
    },
    {
      user_id: session.playerId,
      participant_type: 'PLAYER',
      participant_status: 'CONFIRMED',
    },
  ];
  if (options?.pendingApplicant)
    expected.push({
      user_id: session.applicantId,
      participant_type: 'PLAYER',
      participant_status: 'PENDING',
    });
  expect(initial.participants).toHaveLength(expected.length);
  expect(initial.participants).toEqual(
    expect.arrayContaining(
      expected.map((participant) =>
        expect.objectContaining({
          session_id: session.sessionId,
          ...participant,
        }),
      ),
    ),
  );
  return { actors, session, journal, snapshot, initial };
};

type ApplicationIntegrationFixture = Awaited<
  ReturnType<typeof createApplicationRuntimeFixture>
>;

const createNotificationRuntimeFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  options: Parameters<typeof createNotificationFixture>[3],
  evidence: IntegrationAttemptMeta,
) => {
  const actors = await createNotificationActors(connection, journal);
  evidence.actors = Object.values(actors).map((actor) => actor.identity);
  const { session, feedback } = await createNotificationFixture(
    connection,
    journal,
    actors,
    options,
  );
  return { actors, session, feedback, journal };
};

type NotificationIntegrationFixture = Awaited<
  ReturnType<typeof createNotificationRuntimeFixture>
>;

type NotificationUser = Exclude<keyof NotificationActors, 'anonymous'>;

/** fixture の利用者全員の行を、他人の行が変わっていないことまで見るため RLS を通さずに読む。 */
export const readFixtureUsers = async ({
  actors,
}: NotificationIntegrationFixture) => {
  const ids = Object.values(actors).flatMap(({ identity }) =>
    identity.kind === 'anonymous' ? [] : [identity.appUserId],
  );
  const { data, error } = await createIntegrationAdminClient()
    .from('users')
    .select('*')
    .in('user_id', ids)
    .order('user_id');
  if (!isNil(error) || data?.length !== ids.length)
    throw new Error('fixtureの利用者の行を読み取れませんでした');
  return data;
};

/** 本人の行と、それ以外の利用者の行に分ける。 */
export const splitFixtureUsers = (
  users: Awaited<ReturnType<typeof readFixtureUsers>>,
  userId: string,
) => {
  const own = users.find(({ user_id }) => user_id === userId);
  if (isNil(own)) throw new Error('本人の行がありません');
  return { own, others: users.filter((user) => user !== own) };
};

/**
 * 利用者JWTで、本人に見える通知を新しい順に読む。RLSで本人の通知だけが返る。
 * 1つの操作で作った通知は作成日時が同じになる。その間の並びに意味は無く、IDで並べて毎回同じ順にするだけ。
 */
export const readNotifications = async (
  actor: NotificationActors[NotificationUser],
) => {
  const result = await actor.client
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .order('notification_id');
  if (!isNil(result.error) || isNil(result.data))
    throw new Error('利用者JWTによる通知の観測に失敗しました');
  return result.data;
};

/** セッションの通知1件の形。受け手・操作した人・種類のほかに、フィードバックの対象は持たない。 */
export const sessionNotice = (
  {
    actors,
    session,
  }: Pick<NotificationIntegrationFixture, 'actors' | 'session'>,
  recipient: NotificationUser,
  actor: NotificationUser,
  type: Database['public']['Enums']['notification_type'],
) =>
  expect.objectContaining({
    recipient_id: actors[recipient].identity.appUserId,
    actor_id: actors[actor].identity.appUserId,
    type,
    session_id: session.sessionId,
    feedback_id: null,
    comment_id: null,
    feedback_status: null,
  });

/** 受け手のほかの利用者に見える通知を、利用者ごとのJWTで読んで1つの配列にまとめる。 */
export const readOtherUsersNotifications = async (
  actors: NotificationActors,
  ...recipients: NotificationUser[]
) => {
  const users = (Object.keys(actors) as (keyof NotificationActors)[]).filter(
    (kind): kind is NotificationUser =>
      kind !== 'anonymous' && !recipients.some((user) => user === kind),
  );
  const notifications = await Promise.all(
    users.map((kind) => readNotifications(actors[kind])),
  );
  return notifications.flat();
};

const createScenarioSearchRuntimeFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  seed: Parameters<typeof createScenarioSearchFixture>[3],
  evidence: IntegrationAttemptMeta,
) => {
  const actors = await createCaseActors(connection, journal);
  evidence.actors = Object.values(actors).map((actor) => actor.identity);
  const search = await createScenarioSearchFixture(
    connection,
    journal,
    actors,
    seed,
  );
  return { actors, search, journal };
};

type ScenarioSearchIntegrationFixture = Awaited<
  ReturnType<typeof createScenarioSearchRuntimeFixture>
>;

type IntegrationOperator = Parameters<typeof withIntegrationRequest>[0];
/**
 * 台帳の execution の actorBindings と同じ組。役割（role）を、どの利用者（actor）が受け持つか。
 * role は e2e/ledger/schema.ts の ACTOR_ROLES のどれか、actor は fixture の利用者の種類。
 */
type IntegrationBindings<Actor extends string> = readonly {
  role: ActorRole;
  actor: Actor;
}[];
type IntegrationOperation<Fixture> = (
  fixture: Fixture,
  evidence: IntegrationAttemptMeta,
) => Promise<void>;

/** fixture枠を日単位でずらし、初期値と置換値を別々に作る。 */
export const integrationTimeBlocks = (
  block: AvailabilityTimeBlockInput,
  days: readonly number[] = [0, 1],
): AvailabilityTimeBlockInput[] =>
  days.map((day) => ({
    startAt: new Date(
      Date.parse(block.startAt) + day * 24 * 60 * 60_000,
    ).toISOString(),
    endAt: new Date(
      Date.parse(block.endAt) + day * 24 * 60 * 60_000,
    ).toISOString(),
  }));

/**
 * 拒否試験の旧値は、権限のある利用者JWTによる実RPCで準備・再読取する。
 * RPCは準備中の卓しか確定しないので、ほかの状態の卓は、確定の間だけ準備中にする。
 */
export const seedIntegrationSchedule = async (fixture: IntegrationFixture) => {
  const { sessionId, creatorId, timeBlock } = fixture.session;
  const { client } = fixture.actors['creator-only'];
  const old = integrationTimeBlocks(timeBlock);
  const {
    session: { session_phase: phase },
  } = await fixture.snapshot();
  const setPhase = async (session_phase: typeof phase) => {
    const { error } = await client
      .from('game_sessions')
      .update({ session_phase })
      .eq('game_session_id', sessionId);
    if (!isNil(error)) throw new Error('卓の状態のJWT準備に失敗しました');
  };
  if (phase !== 'PREPARATION') await setPhase('PREPARATION');
  const result = await client.rpc(
    'replace_confirmed_schedule_time_blocks',
    scheduleRpcArguments(sessionId, creatorId, old),
  );
  if (!isNil(result.error)) throw new Error('旧確定枠のJWT準備に失敗しました');
  if (phase !== 'PREPARATION') await setPhase(phase);
  const snapshot = await fixture.snapshot();
  if (
    snapshot.blocks.length !== old.length ||
    snapshot.session.session_phase !== phase
  )
    throw new Error('旧確定枠の再読取が一致しません');
  return snapshot;
};

/** taskごとの独立fixtureを作り、失敗時も全cleanupを待って証跡へ反映する。 */
const withOwnedIntegrationFixture = async <
  Actor extends string,
  Fixture extends { actors: Record<Actor, IntegrationOperator> },
>(
  context: TestContext,
  bindings: IntegrationBindings<Actor>,
  operation: IntegrationOperation<Fixture>,
  createFixture: (
    connection: FixtureConnection,
    journal: FixtureJournal,
    evidence: IntegrationAttemptMeta,
  ) => Promise<Fixture>,
) => {
  const connection = readIntegrationConnection();
  const journal = await createFixtureJournal(connection, {
    project: 'integration',
    workerIndex: 0,
    caseId: context.task.id,
    retry: context.task.result?.retryCount ?? 0,
  });
  const evidence = beginIntegrationEvidence(context, journal);
  const initialAssertions = expect.getState().assertionCalls;
  let bodyAssertions = initialAssertions;
  const failures: unknown[] = [];
  try {
    const fixture = await createFixture(connection, journal, evidence);
    evidence.actorBindings = bindings.map(({ role, actor }) => ({
      role,
      actor: fixture.actors[actor].identity,
    }));
    evidence.clientKind =
      bindings.find(({ role }) => role === 'operator')?.actor === 'anonymous'
        ? 'anonymous'
        : 'user-jwt';
    const operatorBinding = bindings.find(({ role }) => role === 'operator');
    if (isNil(operatorBinding)) throw new Error('実行operatorがありません');
    const operator = fixture.actors[operatorBinding.actor];
    if (operator.identity.kind === 'anonymous') {
      const { data, error } = await operator.client.auth.getUser();
      if (data.user !== null || error?.name !== 'AuthSessionMissingError')
        throw new Error('匿名clientの実認証状態が一致しません');
    } else {
      await assertActorIdentity(
        operator.client,
        operator.identity,
        journal.ownerTag,
      );
    }
    evidence.identityVerified = true;
    evidence.preflight = 'passed';
    bodyAssertions = expect.getState().assertionCalls;
    await operation(fixture, evidence);
    evidence.bodyCompleted = true;
  } catch (error) {
    if (evidence.preflight === 'pending') evidence.preflight = 'failed';
    failures.push(error);
  } finally {
    evidence.bodyAssertionCalls =
      expect.getState().assertionCalls - bodyAssertions;
    evidence.assertionCalls =
      expect.getState().assertionCalls - initialAssertions;
    try {
      const cleanup = await cleanupFixture(connection, journal);
      evidence.cleanup = cleanup.status === 'complete' ? 'complete' : 'failed';
      if (cleanup.status !== 'complete')
        failures.push(new Error('integration fixtureのcleanupが未完了です'));
    } catch (error) {
      evidence.cleanup = 'failed';
      failures.push(error);
    }
    context.task.meta.integration =
      integrationAttemptMetaSchema.parse(evidence);
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1)
    throw new AggregateError(
      failures,
      'integration試験またはcleanupに失敗しました',
    );
};

/** 日程integrationの既定fixtureで実行する。 */
export const withIntegrationFixture = (
  context: TestContext,
  bindings: IntegrationBindings<keyof CaseActors>,
  operation: IntegrationOperation<IntegrationFixture>,
  options: Parameters<typeof createSessionFixture>[3] = {},
) =>
  withOwnedIntegrationFixture(
    context,
    bindings,
    operation,
    (connection, journal, evidence) =>
      createRuntimeFixture(connection, journal, options, evidence),
  );

/** 申請integrationを既存の所有・認証・証跡境界で実行する。 */
export const withApplicationIntegrationFixture = (
  context: TestContext,
  bindings: IntegrationBindings<keyof ApplicationActors>,
  operation: IntegrationOperation<ApplicationIntegrationFixture>,
  options: Parameters<typeof createSessionApplicationFixture>[3] = {},
) =>
  withOwnedIntegrationFixture(
    context,
    bindings,
    operation,
    (connection, journal, evidence) =>
      createApplicationRuntimeFixture(connection, journal, options, evidence),
  );

/** 通知integrationを既存の所有・認証・証跡境界で実行する。 */
export const withNotificationIntegrationFixture = (
  context: TestContext,
  bindings: IntegrationBindings<keyof NotificationActors>,
  operation: IntegrationOperation<NotificationIntegrationFixture>,
  options: Parameters<typeof createNotificationFixture>[3] = {},
) =>
  withOwnedIntegrationFixture(
    context,
    bindings,
    operation,
    (connection, journal, evidence) =>
      createNotificationRuntimeFixture(connection, journal, options, evidence),
  );

/** シナリオ検索integrationを既存の所有・認証・証跡境界で実行する。 */
export const withScenarioSearchIntegrationFixture = (
  context: TestContext,
  bindings: IntegrationBindings<keyof CaseActors>,
  seed: Parameters<typeof createScenarioSearchFixture>[3],
  operation: IntegrationOperation<ScenarioSearchIntegrationFixture>,
) =>
  withOwnedIntegrationFixture(
    context,
    bindings,
    operation,
    (connection, journal, evidence) =>
      createScenarioSearchRuntimeFixture(connection, journal, seed, evidence),
  );

export type {
  IntegrationFixture,
  NotificationIntegrationFixture,
  NotificationUser,
  ScenarioSearchIntegrationFixture,
};
