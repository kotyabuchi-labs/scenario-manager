import { createClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  setFavoriteForCurrentUserAction,
  togglePlayedForCurrentUserAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readIntegrationConnection,
  withIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { Database } from '@/db/types';

const FAVORITE =
  'action:src/app/(main)/scenarios/[id]/actions.ts#setFavoriteForCurrentUserAction';
const PLAYED =
  'action:src/app/(main)/scenarios/[id]/actions.ts#togglePlayedForCurrentUserAction';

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
  const connection = readIntegrationConnection();
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { data, error } = await admin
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
            togglePlayedForCurrentUserAction(scenarioId),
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
    '本人の遊んだ状態だけを切り替え、お気に入りを保つ',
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
            togglePlayedForCurrentUserAction(scenarioId),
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
            togglePlayedForCurrentUserAction(scenarioId),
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
              togglePlayedForCurrentUserAction(scenarioId),
            ),
          ).resolves.toEqual(LOGIN_REQUIRED);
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
              togglePlayedForCurrentUserAction(unknownScenarioId),
            ),
          ).resolves.toMatchObject({ success: false });
          expect(await readPreferences(unknownScenarioId)).toEqual([]);
          expect(await readPreferences(session.scenarioId)).toEqual([]);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, FAVORITE, 'validation');
          completeIntegrationCheck(evidence, PLAYED, 'validation');
        },
      );
    },
  );
});
