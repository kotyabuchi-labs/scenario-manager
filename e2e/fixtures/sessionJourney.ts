import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { createOwnedScenario, FIXTURE_PLAYTIME_MINUTES } from './ownedSession';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { SessionJourneyActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';

/** 通しの流れで遊ぶシナリオだけを作り、プレイヤーを未登録にする口と、画面から作った行を所有に加える口を渡す。 */
export const createSessionJourneyFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  actors: SessionJourneyActors,
) => {
  await assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error('通しの流れのjournalが現在の所有環境と一致しません。');
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
  const createdBy = actors['creator-only'].identity.appUserId;
  const player = actors.applicant.identity;
  const { scenarioId, name: scenarioName } = await createOwnedScenario(
    admin,
    journal,
    { label: 'journey', creatorId: createdBy },
  );

  /**
   * 日程を確定したセッションが、開催の時刻を迎えた状態にする。
   * 日程を開始が過ぎた時刻に置き、進行中へ進める定期処理を、時刻を待たずに動かす。
   */
  const startSession = async (sessionId: string, startAt: string) => {
    const endAt = new Date(
      Date.parse(startAt) + FIXTURE_PLAYTIME_MINUTES * 60_000,
    ).toISOString();
    const blocks = await admin
      .from('game_schedule_time_blocks')
      .update({ start_at: startAt, end_at: endAt })
      .eq('session_id', sessionId)
      .eq('created_by', createdBy)
      .select('session_id');
    if (!isNil(blocks.error) || blocks.data?.length !== 1)
      throw new Error('確定した日程を開催の時刻に移せませんでした。');
    const session = await admin
      .from('game_sessions')
      .update({ schedule_date: startAt })
      .eq('game_session_id', sessionId)
      .eq('created_by_id', createdBy)
      .eq('session_phase', 'PREPARATION')
      .eq('schedule_phase', 'CONFIRMED')
      .select('game_session_id');
    if (!isNil(session.error) || session.data?.length !== 1)
      throw new Error('セッションの開催日時を開催の時刻に移せませんでした。');
    // 内部の関数なので生成した型には無い
    const started = await createClient(
      connection.manifest.apiUrl,
      connection.serviceRoleKey,
      { auth: { persistSession: false, autoRefreshToken: false } },
    ).rpc('start_due_sessions');
    if (!isNil(started.error))
      throw new Error('進行中へ進める定期処理を動かせませんでした。');
  };

  /** プレイヤーの利用者の行だけを消し、ログインはできるがまだ登録していない人にする。 */
  const unregisterPlayer = async () => {
    const removed = await admin
      .from('users')
      .delete()
      .eq('user_id', player.appUserId)
      .eq('auth_user_id', player.authUserId)
      .select('user_id');
    if (!isNil(removed.error) || removed.data?.length !== 1)
      throw new Error('プレイヤーを未登録の状態にできませんでした。');
    await journal.removed({
      kind: 'users',
      id: player.appUserId,
      authUserId: player.authUserId,
    });
  };

  /** 未登録にしたプレイヤーが画面から登録した利用者と、付けたお気に入りを後始末の対象にする。 */
  const ownRegistered = async () => {
    const { data, error } = await admin
      .from('users')
      .select('user_id, user_scenario_preferences(scenario_id)')
      .eq('auth_user_id', player.authUserId)
      .neq('user_id', player.appUserId);
    if (!isNil(error) || isNil(data))
      throw new Error('画面から登録した利用者を確認できませんでした。');
    for (const { user_id: userId, user_scenario_preferences } of data)
      for (const resource of [
        { kind: 'users', id: userId, authUserId: player.authUserId } as const,
        ...user_scenario_preferences.map(
          ({ scenario_id }) =>
            ({
              kind: 'user_scenario_preferences',
              scenarioId: scenario_id,
              userId,
            }) as const,
        ),
      ]) {
        await journal.reserve(resource);
        await journal.record(resource);
      }
  };

  /** 画面から作ったセッションと参加者を後始末の対象にする。 */
  const ownSessions = async () => {
    const { data, error } = await admin
      .from('game_sessions')
      .select('game_session_id, session_participants(user_id)')
      .eq('created_by_id', createdBy);
    if (!isNil(error) || isNil(data))
      throw new Error('画面から作ったセッションを確認できませんでした。');
    for (const { game_session_id: sessionId, session_participants } of data)
      for (const resource of [
        { kind: 'game_sessions', id: sessionId, createdBy } as const,
        ...session_participants.map(
          ({ user_id: userId }) =>
            ({ kind: 'session_participants', sessionId, userId }) as const,
        ),
      ]) {
        await journal.reserve(resource);
        await journal.record(resource);
      }
  };
  /** 画面から作った行を、テストの成否によらず後始末の対象にする。参加者は利用者に依存するので、利用者を先に加える。 */
  const ownCreated = async () => {
    try {
      await ownRegistered();
    } finally {
      await ownSessions();
    }
  };
  return {
    scenarioId,
    scenarioName,
    startSession,
    unregisterPlayer,
    ownCreated,
  };
};
