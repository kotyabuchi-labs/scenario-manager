import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { scenarioSearchTagName } from './fixtureSchema';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { CaseActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';
import type { FixtureResource } from './fixtureSchema';

type Tables = Database['public']['Tables'];
type UserKind = Exclude<keyof CaseActors, 'anonymous'>;

/** supabase/seed.sql が入れるシステム。 */
export const SEARCH_SYSTEMS = {
  a: { systemId: '00000000000000000000000001', name: 'E2Eテストシステム' },
  b: { systemId: '00000000000000000000000002', name: 'E2EテストシステムB' },
  c: { systemId: '00000000000000000000000003', name: 'E2EテストシステムC' },
} as const;

/** 1件目の登録日時。書いた順に1分ずつ新しくする。 */
const FIRST_CREATED_AT = Date.UTC(2026, 0, 1);
const MINUTE = 60_000;
const SESSION_CAPACITY = 4;

/** シナリオの関連セッション1件。作成者は常に creator-only。 */
type RelatedSessionSeed = Pick<
  Tables['game_sessions']['Insert'],
  'session_name'
> &
  Partial<
    Pick<Tables['game_sessions']['Insert'], 'visibility' | 'session_phase'>
  > & {
    /** 参加者の行。GM も書く。 */
    participants: readonly {
      user: UserKind;
      type: Tables['session_participants']['Row']['participant_type'];
      status: Tables['session_participants']['Row']['participant_status'];
    }[];
  };

/** 検索の対象にするシナリオ1件。書かない人数・時間・作者・配布URLは未登録のままにする。 */
type ScenarioSeed = Partial<
  Pick<
    Tables['scenarios']['Insert'],
    | 'author'
    | 'min_player'
    | 'max_player'
    | 'min_playtime'
    | 'max_playtime'
    | 'distribute_url'
  >
> & {
  name: string;
  system?: keyof typeof SEARCH_SYSTEMS;
  /** case の中のタグの名前。初めて出た名前のタグを作る。 */
  tags?: readonly string[];
  /** お気に入りにした利用者。 */
  likedBy?: readonly UserKind[];
  /** プレイ済みにした利用者。 */
  playedBy?: readonly UserKind[];
  sessions?: readonly RelatedSessionSeed[];
};

/** 検索と詳細で使うシナリオを、書いた順に登録された状態で作る。タグ・利用者の設定行・関連セッションと参加者も所有する。 */
export const createScenarioSearchFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  actors: CaseActors,
  seeds: readonly ScenarioSeed[],
) => {
  assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error('シナリオ検索のjournalが現在の所有環境と一致しません。');
  const names = seeds.map(({ name }) => name);
  if (names.length === 0 || new Set(names).size !== names.length)
    throw new Error('検索するシナリオは、1件以上を重ならない名前で書きます。');
  const admin = createClient<Database>(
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
  /** 作る前に所有を記録し、途中の失敗も後始末の対象にする。 */
  const own = async (
    resource: FixtureResource,
    insert: () => PromiseLike<{
      status: number;
      error: { code: string } | null;
    }>,
  ) => {
    await journal.reserve(resource);
    const { status, error } = await insert();
    // 行の値や接続先が含まれうるので、エラーの本文は載せない。
    if (!isNil(error))
      throw new Error(
        `シナリオ検索のfixtureの作成に失敗しました（${resource.kind} status=${status} code=${error.code}）。`,
      );
    await journal.record(resource);
  };

  const createdBy = actors['creator-only'].identity.appUserId;

  /** シナリオの関連セッションと、その参加者を作る。 */
  const createSession = async (
    scenarioId: string,
    { participants, ...session }: RelatedSessionSeed,
  ) => {
    const sessionId = ulid();
    const keeper = participants.find(({ type }) => type === 'KEEPER');
    await own({ kind: 'game_sessions', id: sessionId, createdBy }, () =>
      admin.from('game_sessions').insert({
        visibility: 'PUBLIC',
        session_phase: 'RECRUITING',
        ...session,
        game_session_id: sessionId,
        scenario_id: scenarioId,
        created_by_id: createdBy,
        keeper_id: isNil(keeper)
          ? null
          : actors[keeper.user].identity.appUserId,
        max_participant_count: SESSION_CAPACITY,
        remaining_seat_count: SESSION_CAPACITY,
      }),
    );
    for (const { user, type, status } of participants) {
      const userId = actors[user].identity.appUserId;
      await own({ kind: 'session_participants', sessionId, userId }, () =>
        admin.from('session_participants').insert({
          session_id: sessionId,
          user_id: userId,
          participant_type: type,
          participant_status: status,
        }),
      );
    }
  };

  const tags = new Map<string, { tagId: string; name: string }>();
  for (const key of new Set(seeds.flatMap((seed) => seed.tags ?? []))) {
    const tag = {
      tagId: ulid(),
      name: scenarioSearchTagName(journal.ownerTag, key),
    };
    await own({ kind: 'tags', id: tag.tagId, name: tag.name }, () =>
      admin.from('tags').insert({ tag_id: tag.tagId, name: tag.name }),
    );
    tags.set(key, tag);
  }
  const tag = (key: string) => {
    const value = tags.get(key);
    if (isNil(value)) throw new Error(`タグ「${key}」を作っていません。`);
    return value;
  };

  const nameById = new Map<string, string>();
  for (const [index, seed] of seeds.entries()) {
    const {
      system = 'a',
      tags: tagKeys = [],
      likedBy = [],
      playedBy = [],
      sessions = [],
      ...columns
    } = seed;
    const createdAt = FIRST_CREATED_AT + index * MINUTE;
    // IDの並びも登録した順にそろえる。
    const scenarioId = ulid(createdAt);
    await own({ kind: 'scenarios', id: scenarioId, createdBy }, () =>
      admin.from('scenarios').insert({
        ...columns,
        scenario_id: scenarioId,
        scenario_system_id: SEARCH_SYSTEMS[system].systemId,
        created_by_id: createdBy,
        created_at: new Date(createdAt).toISOString(),
        source_type: 'manual',
      }),
    );
    nameById.set(scenarioId, seed.name);
    for (const key of tagKeys) {
      const { tagId } = tag(key);
      await own({ kind: 'scenario_tags', scenarioId, tagId }, () =>
        admin
          .from('scenario_tags')
          .insert({ scenario_id: scenarioId, tag_id: tagId }),
      );
    }
    for (const kind of new Set([...likedBy, ...playedBy])) {
      const userId = actors[kind].identity.appUserId;
      await own({ kind: 'user_scenario_preferences', scenarioId, userId }, () =>
        admin.from('user_scenario_preferences').insert({
          scenario_id: scenarioId,
          user_id: userId,
          is_like: likedBy.includes(kind),
          is_played: playedBy.includes(kind),
          is_watched: false,
          can_keeper: false,
          had_scenario: false,
        }),
      );
    }
    for (const session of sessions) await createSession(scenarioId, session);
  }
  return { nameById, tag, tags: [...tags.values()] };
};

export type { RelatedSessionSeed, ScenarioSeed };
