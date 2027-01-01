import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  setFavoriteForCurrentUserAction,
  setPlayedForCurrentUserAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withIntegrationFixture,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Database } from '@/db/types';
import type { ScenarioSeed } from '../../../../../../e2e/fixtures/scenarioSearch';

const FAVORITE =
  'action:src/app/(main)/scenarios/[id]/actions.ts#setFavoriteForCurrentUserAction';
const PLAYED =
  'action:src/app/(main)/scenarios/[id]/actions.ts#setPlayedForCurrentUserAction';

const LOGIN_REQUIRED = {
  success: false,
  error: { reason: 'unauthenticated', message: 'ログインが必要です' },
};

type Preference = Pick<
  Database['public']['Tables']['user_scenario_preferences']['Row'],
  | 'user_id'
  | 'is_like'
  | 'is_played'
  | 'is_watched'
  | 'can_keeper'
  | 'had_scenario'
>;

/** 他人の行が増えていないことまで見るため、RLSを通さずシナリオ単位で全行を読む。 */
const readPreferences = async (scenarioId: string): Promise<Preference[]> => {
  const { data, error } = await createIntegrationAdminClient()
    .from('user_scenario_preferences')
    .select('user_id, is_like, is_played, is_watched, can_keeper, had_scenario')
    .eq('scenario_id', scenarioId)
    .order('user_id');
  if (!isNil(error) || isNil(data))
    throw new Error('シナリオの設定行を読み取れませんでした');
  return data;
};

const row = (userId: string, values: Partial<Preference>): Preference => ({
  user_id: userId,
  is_like: false,
  is_played: false,
  is_watched: false,
  can_keeper: false,
  had_scenario: false,
  ...values,
});

/** Actionが作る設定行を、fixtureのcleanupで消せるよう記録する。 */
const preferenceResource = (scenarioId: string, userId: string) =>
  ({ kind: 'user_scenario_preferences', scenarioId, userId }) as const;

/** 2件のシナリオに、2人の利用者の記録がある状態。 */
const RECORDED: ScenarioSeed[] = [
  {
    name: '一つ目',
    likedBy: ['confirmed-player'],
    playedBy: ['confirmed-player', 'outsider'],
  },
  { name: '二つ目', likedBy: ['confirmed-player', 'outsider'] },
];

/** RECORDED のシナリオの ID・利用者の ID と、作った直後の行を返す。 */
const openRecorded = async ({
  search,
  actors,
}: ScenarioSearchIntegrationFixture) => {
  const [first, second] = [...search.nameById.keys()];
  if (isNil(first) || isNil(second))
    throw new Error('記録のあるシナリオが2件ありません');
  const playerId = actors['confirmed-player'].identity.appUserId;
  const outsiderId = actors.outsider.identity.appUserId;
  const byUser = (a: Preference, b: Preference) =>
    a.user_id < b.user_id ? -1 : 1;
  const rows = {
    first: [
      row(playerId, { is_like: true, is_played: true }),
      row(outsiderId, { is_played: true }),
    ].sort(byUser),
    second: [
      row(playerId, { is_like: true }),
      row(outsiderId, { is_like: true }),
    ].sort(byUser),
  };
  expect(await readPreferences(first)).toEqual(rows.first);
  expect(await readPreferences(second)).toEqual(rows.second);
  return { first, second, playerId, outsiderId, rows };
};

describe.sequential('シナリオのお気に入り・遊んだActionの利用者JWT境界', () => {
  test(
    '本人のお気に入りだけを保存・解除し、遊んだ状態を保つ',
    {
      meta: {
        ledger: {
          caseId: 'scenario-favorite-persist',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async ({ actors, session, journal }, evidence) => {
          const { scenarioId, playerId } = session;
          const operator = actors['confirmed-player'];
          expect(await readPreferences(scenarioId)).toEqual([]);
          const resource = preferenceResource(scenarioId, playerId);
          await journal.reserve(resource);

          await withIntegrationRequest(operator, journal.ownerTag, () =>
            setFavoriteForCurrentUserAction(scenarioId, true),
          );
          expect(await readPreferences(scenarioId)).toEqual([
            row(playerId, { is_like: true }),
          ]);
          await journal.record(resource);
          expect(revalidatePath).toHaveBeenCalledWith(
            `/scenarios/${scenarioId}`,
          );
          expect(revalidatePath).toHaveBeenCalledWith('/home');

          // 既存の行では、お気に入り以外の設定を書き換えない。
          await withIntegrationRequest(operator, journal.ownerTag, () =>
            setPlayedForCurrentUserAction(scenarioId, true),
          );
          await withIntegrationRequest(operator, journal.ownerTag, () =>
            setFavoriteForCurrentUserAction(scenarioId, false),
          );
          expect(await readPreferences(scenarioId)).toEqual([
            row(playerId, { is_like: false, is_played: true }),
          ]);
          completeIntegrationCheck(evidence, FAVORITE, 'persist');
          completeIntegrationCheck(evidence, FAVORITE, 'authorization');
        },
      );
    },
  );

  test(
    '本人の遊んだ状態だけを保存・解除し、お気に入りを保つ',
    {
      meta: {
        ledger: {
          caseId: 'scenario-played-persist',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async ({ actors, session, journal }, evidence) => {
          const { scenarioId, playerId } = session;
          const operator = actors['confirmed-player'];
          const resource = preferenceResource(scenarioId, playerId);
          await journal.reserve(resource);

          await withIntegrationRequest(operator, journal.ownerTag, () =>
            setPlayedForCurrentUserAction(scenarioId, true),
          );
          expect(await readPreferences(scenarioId)).toEqual([
            row(playerId, { is_played: true }),
          ]);
          await journal.record(resource);
          expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(
            `/scenarios/${scenarioId}`,
          );

          await withIntegrationRequest(operator, journal.ownerTag, () =>
            setFavoriteForCurrentUserAction(scenarioId, true),
          );
          await withIntegrationRequest(operator, journal.ownerTag, () =>
            setPlayedForCurrentUserAction(scenarioId, false),
          );
          expect(await readPreferences(scenarioId)).toEqual([
            row(playerId, { is_like: true, is_played: false }),
          ]);
          completeIntegrationCheck(evidence, PLAYED, 'persist');
          completeIntegrationCheck(evidence, PLAYED, 'authorization');
        },
      );
    },
  );

  test(
    '未ログインのお気に入りと遊んだを拒否し、行を作らない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-preference-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        async ({ actors, session, journal }, evidence) => {
          const { scenarioId } = session;
          await expect(
            withIntegrationRequest(actors.anonymous, journal.ownerTag, () =>
              setFavoriteForCurrentUserAction(scenarioId, true),
            ),
          ).resolves.toEqual(LOGIN_REQUIRED);
          await expect(
            withIntegrationRequest(actors.anonymous, journal.ownerTag, () =>
              setPlayedForCurrentUserAction(scenarioId, true),
            ),
          ).resolves.toEqual(LOGIN_REQUIRED);
          // Action を通さず DB を直接呼んでも、利用者を名乗って記録を作れない。
          for (const values of [{ is_like: true }, { is_played: true }]) {
            const created = await actors.anonymous.client
              .from('user_scenario_preferences')
              .insert({
                scenario_id: scenarioId,
                ...row(session.playerId, values),
              });
            expect(created.error?.code).toBe('42501');
          }
          expect(await readPreferences(scenarioId)).toEqual([]);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, FAVORITE, 'authorization');
          completeIntegrationCheck(evidence, PLAYED, 'authorization');
        },
      );
    },
  );

  test(
    '存在しないシナリオへのお気に入りと遊んだを拒否し、行を作らない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-preference-unknown-scenario',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async ({ actors, session, journal }, evidence) => {
          const operator = actors['confirmed-player'];
          const unknownScenarioId = ulid();
          await expect(
            withIntegrationRequest(operator, journal.ownerTag, () =>
              setFavoriteForCurrentUserAction(unknownScenarioId, true),
            ),
          ).resolves.toMatchObject({ success: false });
          await expect(
            withIntegrationRequest(operator, journal.ownerTag, () =>
              setPlayedForCurrentUserAction(unknownScenarioId, true),
            ),
          ).resolves.toMatchObject({ success: false });
          // アプリを通さずに DB へ書いても、作れない。
          for (const client of [
            operator.client,
            createIntegrationAdminClient(),
          ]) {
            const { error } = await client
              .from('user_scenario_preferences')
              .insert({
                scenario_id: unknownScenarioId,
                ...row(session.playerId, { is_like: true }),
              });
            expect(error?.code).toBe('23503');
          }
          expect(await readPreferences(unknownScenarioId)).toEqual([]);
          expect(await readPreferences(session.scenarioId)).toEqual([]);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, FAVORITE, 'validation');
          completeIntegrationCheck(evidence, PLAYED, 'validation');
        },
      );
    },
  );

  test(
    'ほかの利用者の記録は、DB を直接呼んでも作れず、変えられず、消せない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-preference-others',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        RECORDED,
        async (fixture, evidence) => {
          const { first, second, playerId, outsiderId, rows } =
            await openRecorded(fixture);
          const { client } = fixture.actors.outsider;
          const keeperId = fixture.actors['keeper-only'].identity.appUserId;
          const table = () => client.from('user_scenario_preferences');

          const created = await table().insert({
            scenario_id: first,
            ...row(keeperId, { is_like: true }),
          });
          expect(created.error?.code).toBe('42501');
          const overwritten = await table().upsert({
            scenario_id: first,
            ...row(playerId, {}),
          });
          expect(overwritten.error?.code).toBe('42501');
          // 自分の記録を、ほかの利用者のものに付け替えることもできない。
          const handedOver = await table()
            .update({ user_id: keeperId })
            .eq('scenario_id', first)
            .eq('user_id', outsiderId);
          expect(handedOver.error?.code).toBe('42501');

          const changed = await table()
            .update({ is_like: false, is_played: false })
            .eq('user_id', playerId)
            .select('user_id');
          expect(changed).toMatchObject({ error: null, data: [] });
          const removed = await table()
            .delete()
            .eq('user_id', playerId)
            .select('user_id');
          expect(removed).toMatchObject({ error: null, data: [] });

          expect(await readPreferences(first)).toEqual(rows.first);
          expect(await readPreferences(second)).toEqual(rows.second);
          completeIntegrationCheck(evidence, FAVORITE, 'rls');
          completeIntegrationCheck(evidence, PLAYED, 'rls');
        },
      );
    },
  );

  test(
    '同じ利用者が同じシナリオに持つ記録は、どの経路からも2件目を作れない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-preference-single',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        RECORDED,
        async (fixture, evidence) => {
          const { first, playerId, rows } = await openRecorded(fixture);
          const operator = fixture.actors['confirmed-player'];
          for (const client of [
            operator.client,
            createIntegrationAdminClient(),
          ]) {
            const { error } = await client
              .from('user_scenario_preferences')
              .insert({ scenario_id: first, ...row(playerId, {}) });
            expect(error?.code).toBe('23505');
          }
          expect(await readPreferences(first)).toEqual(rows.first);

          const ownRows = async () =>
            (await readPreferences(first)).filter(
              ({ user_id }) => user_id === playerId,
            );
          await withIntegrationRequest(operator, fixture.journal.ownerTag, () =>
            setFavoriteForCurrentUserAction(first, false),
          );
          await withIntegrationRequest(operator, fixture.journal.ownerTag, () =>
            setPlayedForCurrentUserAction(first, false),
          );
          expect(await ownRows()).toEqual([row(playerId, {})]);
          completeIntegrationCheck(evidence, FAVORITE, 'persist');
          completeIntegrationCheck(evidence, PLAYED, 'persist');
        },
      );
    },
  );

  test(
    'シナリオを削除すると、そのシナリオの記録だけがすべて消える',
    {
      meta: {
        ledger: {
          caseId: 'scenario-preference-scenario-deleted',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        RECORDED,
        async (fixture, evidence) => {
          const { first, second, rows } = await openRecorded(fixture);
          const { error } = await createIntegrationAdminClient()
            .from('scenarios')
            .delete()
            .eq('scenario_id', first);
          expect(error).toBeNull();
          expect(await readPreferences(first)).toEqual([]);
          expect(await readPreferences(second)).toEqual(rows.second);
          completeIntegrationCheck(evidence, FAVORITE, 'persist');
          completeIntegrationCheck(evidence, PLAYED, 'persist');
        },
      );
    },
  );

  test(
    '利用者を削除すると、その利用者の記録だけがすべて消える',
    {
      meta: {
        ledger: {
          caseId: 'scenario-preference-user-deleted',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        RECORDED,
        async (fixture, evidence) => {
          const { first, second, playerId, rows } = await openRecorded(fixture);
          const { error } = await createIntegrationAdminClient()
            .from('users')
            .delete()
            .eq('user_id', playerId);
          expect(error).toBeNull();
          const withoutPlayer = (preferences: Preference[]) =>
            preferences.filter(({ user_id }) => user_id !== playerId);
          expect(await readPreferences(first)).toEqual(
            withoutPlayer(rows.first),
          );
          expect(await readPreferences(second)).toEqual(
            withoutPlayer(rows.second),
          );
          completeIntegrationCheck(evidence, FAVORITE, 'persist');
          completeIntegrationCheck(evidence, PLAYED, 'persist');
        },
      );
    },
  );
});
