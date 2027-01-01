import { describe, expect, test } from 'vitest';

import { fixtureUserName } from '../../../../../../e2e/fixtures/fixtureUserName';
import { searchUsersAction } from '../actions';
import { MEMBER_SEARCH_FAILED_MESSAGE } from '../messages';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { withSessions } from '@/__tests__/helpers/sessionsIntegration';
import { err, ok } from '@/types/result';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';

const ACTION =
  'action:src/app/(main)/sessions/memberSearch/actions.ts#searchUsersAction';

/** 利用者のログインで、画面と同じ Action を呼ぶ。 */
const searchAs = (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: Actor,
  query: string,
) =>
  withIntegrationRequest(actors[actor], journal.ownerTag, () =>
    searchUsersAction(query),
  );

/** ユーザーIDのうち、この利用者だけに一致する後ろの部分。 */
const ownPart = (
  { actors }: ScenarioSearchIntegrationFixture,
  person: Exclude<
    keyof ScenarioSearchIntegrationFixture['actors'],
    'anonymous'
  >,
) => actors[person].identity.appUserId.toLowerCase().slice(8);

describe.sequential('利用者の検索の利用者JWT境界', () => {
  test(
    'ユーザーIDか表示名の一部を2文字以上入れると、一致する利用者だけを返す',
    {
      meta: {
        ledger: {
          caseId: 'session-member-search',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [],
        async (fixture, evidence) => {
          const outsider = {
            user_id: fixture.actors.outsider.identity.appUserId,
            user_name: fixtureUserName(
              fixture.actors.outsider.identity.appUserId,
            ),
            nickname: 'E2E outsider',
            image: null,
          };

          const word = ownPart(fixture, 'outsider');
          expect(await searchAs(fixture, 'creator-only', word)).toEqual(
            ok([outsider]),
          );

          const byNickname = await searchAs(fixture, 'creator-only', 'OUTSID');
          expect(byNickname).toEqual(ok(expect.arrayContaining([outsider])));
          if (!byNickname.success) return;
          expect(
            byNickname.data.every(
              ({ nickname }) => nickname === 'E2E outsider',
            ),
          ).toBe(true);

          expect(await searchAs(fixture, 'creator-only', 'e')).toEqual(ok([]));
          completeIntegrationCheck(evidence, ACTION, 'response');
        },
      );
    },
  );

  test(
    'ログインしていない呼び出しは、理由を返して断り、利用者を返さない',
    {
      meta: {
        ledger: {
          caseId: 'session-member-search-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'anonymous',
        [],
        async (fixture, evidence) => {
          expect(
            await searchAs(fixture, 'anonymous', ownPart(fixture, 'outsider')),
          ).toEqual(
            err({
              message: `${MEMBER_SEARCH_FAILED_MESSAGE}。ログインが必要です`,
            }),
          );
          completeIntegrationCheck(evidence, ACTION, 'authorization');
        },
      );
    },
  );
});
