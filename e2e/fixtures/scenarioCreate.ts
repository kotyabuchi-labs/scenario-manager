import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { scenarioCreateTagName } from './fixtureSchema';
import { createOwnedRows } from './ownedRow';

import { isDeepStrictEqual } from 'node:util';

import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { ScenarioCreateActors } from './actors';
import type { FixtureJournal } from './fixtureManifest';

/** 登録画面で選ぶタグを作り、画面から登録されたシナリオを所有に加える口を渡す。 */
export const createScenarioCreateFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
  actors: ScenarioCreateActors,
) => {
  await assertFixtureConnection(connection);
  if (!isDeepStrictEqual(journal.owner.lease, connection.lease))
    throw new Error('シナリオ登録のjournalが現在の所有環境と一致しません。');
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
  const tagId = ulid();
  const tagName = scenarioCreateTagName(journal.ownerTag);
  await createOwnedRows(
    journal,
    [{ kind: 'tags', id: tagId, name: tagName }],
    () =>
      admin
        .from('tags')
        .insert({ tag_id: tagId, name: tagName })
        .select('tag_id, name')
        .single(),
    { tag_id: tagId, name: tagName },
    'シナリオ登録のfixtureのタグ作成に失敗しました。',
  );

  /** このcaseの利用者が登録したシナリオ。 */
  const findCreated = async () => {
    const { data, error } = await admin
      .from('scenarios')
      .select('scenario_id, name, scenario_tags(tag_id)')
      .eq('created_by_id', createdBy);
    if (!isNil(error) || isNil(data))
      throw new Error('登録したシナリオを確認できませんでした。');
    return data;
  };

  /** 画面から登録した行を、テストの成否によらず後始末の対象にする。 */
  const ownCreated = async () => {
    for (const {
      scenario_id: scenarioId,
      scenario_tags,
    } of await findCreated())
      for (const resource of [
        { kind: 'scenarios', id: scenarioId, createdBy } as const,
        ...scenario_tags.map(
          ({ tag_id }) =>
            ({ kind: 'scenario_tags', scenarioId, tagId: tag_id }) as const,
        ),
      ]) {
        await journal.reserve(resource);
        await journal.record(resource);
      }
  };
  return { tagName, findCreated, ownCreated };
};
