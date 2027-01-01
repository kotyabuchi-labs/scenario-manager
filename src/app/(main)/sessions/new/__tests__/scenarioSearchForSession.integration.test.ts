import { describe, expect, test } from 'vitest';

import { searchScenariosForSessionAction } from '../actions';
import {
  SCENARIO_SEARCH_FAILED_MESSAGE,
  SMART_FILTER_FAILED_MESSAGE,
} from '../searchFailedMessages';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { withOutage } from '@/__tests__/helpers/withOutage';
import { err, ok } from '@/types/result';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const ACTION =
  'action:src/app/(main)/sessions/new/actions.ts#searchScenariosForSessionAction';

type SearchParams = Parameters<typeof searchScenariosForSessionAction>[0];

const NO_FILTER = {
  unplayedByPlayers: false,
  canKeeper: false,
  ownedByMembers: false,
};
const PREFERENCES = '/rest/v1/user_scenario_preferences';

/** 利用者のログインで、画面と同じ Action を呼ぶ。 */
const searchAs = (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: keyof ScenarioSearchIntegrationFixture['actors'],
  params: SearchParams,
) =>
  withIntegrationRequest(actors[actor], journal.ownerTag, () =>
    searchScenariosForSessionAction(params),
  );

describe.sequential('セッションに使うシナリオの検索の利用者JWT境界', () => {
  test(
    '招待した人のプレイ状況を取得できなければ、どの絞り込みでも、絞り込めた結果としてシナリオを返さない',
    {
      meta: {
        ledger: {
          caseId: 'session-scenario-filter-outage',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [
          { name: '遊んだ館', playedBy: ['confirmed-player'] },
          { name: '遊んでいない館' },
        ],
        async (fixture, evidence) => {
          const invited = (participantType: 'PLAYER' | 'KEEPER') => [
            {
              userId: fixture.actors['confirmed-player'].identity.appUserId,
              participantType,
            },
          ];
          const unplayed = {
            scenarioName: '館',
            smartFilters: { ...NO_FILTER, unplayedByPlayers: true },
            invitedMembers: invited('PLAYER'),
          };
          expect(await searchAs(fixture, 'creator-only', unplayed)).toEqual(
            ok([expect.objectContaining({ name: '遊んでいない館' })]),
          );

          const [playedId] = [...fixture.search.nameById].flatMap(
            ([scenarioId, name]) => (name === '遊んだ館' ? [scenarioId] : []),
          );
          const searches: SearchParams[] = [
            unplayed,
            {
              ...unplayed,
              smartFilters: { ...NO_FILTER, ownedByMembers: true },
            },
            {
              ...unplayed,
              smartFilters: { ...NO_FILTER, canKeeper: true },
              invitedMembers: invited('KEEPER'),
            },
            // シナリオの ID や URL で探すとき
            { ...unplayed, scenarioId: String(playedId) },
          ];
          for (const params of searches) {
            expect(
              await withOutage(PREFERENCES, () =>
                searchAs(fixture, 'creator-only', params),
              ),
            ).toEqual(err({ message: SMART_FILTER_FAILED_MESSAGE }));
          }
          completeIntegrationCheck(evidence, ACTION, 'response');
        },
      );
    },
  );

  test(
    'ログインしていない呼び出しは、理由を返して断り、シナリオを返さない',
    {
      meta: {
        ledger: {
          caseId: 'session-scenario-search-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [{ name: '遊んでいない館' }],
        async (fixture, evidence) => {
          expect(
            await searchAs(fixture, 'anonymous', { scenarioName: '館' }),
          ).toEqual(
            err({
              message: `${SCENARIO_SEARCH_FAILED_MESSAGE}。ログインが必要です`,
            }),
          );
          completeIntegrationCheck(evidence, ACTION, 'authorization');
        },
      );
    },
  );
});
