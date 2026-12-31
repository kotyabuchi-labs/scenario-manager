import { ulid } from 'ulid';

import { createOwnedRows } from './ownedRow';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/db/types';
import type { FixtureJournal } from './fixtureManifest';

/** seed にある既定のシステム。 */
export const FIXTURE_SYSTEM_ID = '00000000000000000000000001';
export const FIXTURE_PLAYTIME_MINUTES = 120;
export const FIXTURE_PLAYER_CAPACITY = 2;

type Admin = SupabaseClient<Database>;
type SessionColumns = Pick<
  Database['public']['Tables']['game_sessions']['Insert'],
  'session_phase' | 'schedule_phase' | 'schedule_date' | 'schedule_confirmed_at'
>;

/** 作成者のシナリオを1つ、journal に記録しながら作る。 */
export const createOwnedScenario = async (
  admin: Admin,
  journal: FixtureJournal,
  { label, creatorId }: { label: string; creatorId: string },
) => {
  const scenarioId = ulid();
  const name = `E2E ${label} scenario ${scenarioId}`;
  await createOwnedRows(
    journal,
    [{ kind: 'scenarios', id: scenarioId, createdBy: creatorId }],
    () =>
      admin
        .from('scenarios')
        .insert({
          scenario_id: scenarioId,
          scenario_system_id: FIXTURE_SYSTEM_ID,
          created_by_id: creatorId,
          name,
          source_type: 'manual',
          min_player: 1,
          max_player: FIXTURE_PLAYER_CAPACITY,
          min_playtime: FIXTURE_PLAYTIME_MINUTES,
          max_playtime: FIXTURE_PLAYTIME_MINUTES,
        })
        .select('scenario_id, created_by_id')
        .single(),
    { scenario_id: scenarioId, created_by_id: creatorId },
    `${label}のfixtureのシナリオ作成に失敗しました。`,
  );
  return { scenarioId, name };
};

/**
 * 作成者のシナリオと、それを遊ぶ公開のセッションを1つずつ、journal に記録しながら作る。
 * 参加者の行は作らない（作る側の fixture が、トリガーの影響を見て決める）。
 */
export const createOwnedScenarioSession = async (
  admin: Admin,
  journal: FixtureJournal,
  input: {
    label: string;
    creatorId: string;
    keeperId: string;
    session: SessionColumns;
  },
) => {
  const { label, creatorId, keeperId, session } = input;
  const { scenarioId } = await createOwnedScenario(admin, journal, {
    label,
    creatorId,
  });
  const sessionId = ulid();
  await createOwnedRows(
    journal,
    [{ kind: 'game_sessions', id: sessionId, createdBy: creatorId }],
    () =>
      admin
        .from('game_sessions')
        .insert({
          game_session_id: sessionId,
          scenario_id: scenarioId,
          created_by_id: creatorId,
          keeper_id: keeperId,
          session_name: `E2E ${label} session ${sessionId}`,
          visibility: 'PUBLIC',
          recruited_player_count: FIXTURE_PLAYER_CAPACITY,
          max_participant_count: FIXTURE_PLAYER_CAPACITY,
          remaining_seat_count: FIXTURE_PLAYER_CAPACITY,
          ...session,
        })
        .select(
          'game_session_id, created_by_id, keeper_id, session_phase, schedule_phase',
        )
        .single(),
    {
      game_session_id: sessionId,
      created_by_id: creatorId,
      keeper_id: keeperId,
      session_phase: session.session_phase,
      schedule_phase: session.schedule_phase,
    },
    `${label}のfixtureのセッション作成に失敗しました。`,
  );
  return { scenarioId, sessionId };
};
