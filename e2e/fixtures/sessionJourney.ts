import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { createOwnedScenario, FIXTURE_PLAYTIME_MINUTES } from './ownedSession';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { SessionJourneyActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';

/** 通しの流れで遊ぶシナリオだけを作り、画面から作ったセッションを所有に加える口を渡す。 */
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
  const { scenarioId, name: scenarioName } = await createOwnedScenario(
    admin,
    journal,
    { label: 'journey', creatorId: createdBy },
  );

  /**
   * 日程を確定したセッションが、開催の時刻を迎えた状態にする（日程を開始が過ぎた時刻に置き、進行中にする）。
   * 進行中へは開始時刻を過ぎると自動で進む約束（sessions.detail.rule.auto-start）だが、まだ実装が無い（#143）。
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
      .update({ schedule_date: startAt, session_phase: 'IN_PROGRESS' })
      .eq('game_session_id', sessionId)
      .eq('created_by_id', createdBy)
      .eq('session_phase', 'PREPARATION')
      .eq('schedule_phase', 'CONFIRMED')
      .select('game_session_id');
    if (!isNil(session.error) || session.data?.length !== 1)
      throw new Error('日程の確定したセッションを進行中にできませんでした。');
  };

  /** 画面から作ったセッションと参加者を、テストの成否によらず後始末の対象にする。 */
  const ownCreated = async () => {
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
  return { scenarioId, scenarioName, startSession, ownCreated };
};
