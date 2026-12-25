import { afterEach, describe, expect, it, vi } from 'vitest';

import { createSessionJourneyActors } from '../../e2e/fixtures/actors';
import { createSessionJourneyFixture } from '../../e2e/fixtures/sessionJourney';
import { fixtureContext, mockFixtureApi } from './fixtures/fixtureApi';

afterEach(() => vi.unstubAllGlobals());

/** actorの2人分（auth-userとusers）の資源の数。 */
const ACTOR_RESOURCES = 4;

describe('通しの流れのisolatedのfixture', () => {
  it('GM名義のシナリオを所有してから渡し、別の環境のjournalは拒否する', async () => {
    const { connection, journal, events } = fixtureContext();
    mockFixtureApi(events);
    const actors = await createSessionJourneyActors(connection, journal);
    const { scenarioId } = await createSessionJourneyFixture(
      connection,
      journal,
      actors,
    );
    expect(journal.snapshot().resources.slice(ACTOR_RESOURCES)).toEqual([
      {
        resource: {
          kind: 'scenarios',
          id: scenarioId,
          createdBy: actors['creator-only'].identity.appUserId,
        },
        status: 'created',
      },
    ]);

    await expect(
      createSessionJourneyFixture(
        connection,
        {
          ...journal,
          owner: {
            ...journal.owner,
            lease: { ...journal.owner.lease, runId: 'f'.repeat(12) },
          },
        },
        actors,
      ),
    ).rejects.toThrow('journalが現在の所有環境と一致しません');
  });

  it('プレイヤーを未登録にし、画面から登録し直した利用者とお気に入りを所有に加える', async () => {
    const { connection, journal, events } = fixtureContext();
    const api = mockFixtureApi(events);
    const actors = await createSessionJourneyActors(connection, journal);
    const { scenarioId, unregisterPlayer, ownCreated } =
      await createSessionJourneyFixture(connection, journal, actors);
    const player = actors.applicant.identity;
    const registeredId = '01J00000000000000000000009';
    const json = (value: unknown) =>
      new Response(JSON.stringify(value), {
        headers: { 'content-type': 'application/json' },
      });
    api.controls.intercept = ({ url, method }) => {
      if (url.pathname === '/rest/v1/users' && method === 'DELETE')
        return json([{ user_id: url.searchParams.get('user_id')?.slice(3) }]);
      if (url.pathname === '/rest/v1/users' && method === 'GET')
        return url.searchParams.get('user_id') === `neq.${player.appUserId}` &&
          url.searchParams.get('auth_user_id') === `eq.${player.authUserId}`
          ? json([
              {
                user_id: registeredId,
                user_scenario_preferences: [{ scenario_id: scenarioId }],
              },
            ])
          : undefined;
      if (url.pathname === '/rest/v1/game_sessions') return json([]);
      return undefined;
    };

    await unregisterPlayer();
    expect(journal.removed).toHaveBeenCalledWith({
      kind: 'users',
      id: player.appUserId,
      authUserId: player.authUserId,
    });

    await ownCreated();
    expect(journal.snapshot().resources.slice(ACTOR_RESOURCES + 1)).toEqual([
      {
        resource: {
          kind: 'users',
          id: registeredId,
          authUserId: player.authUserId,
        },
        status: 'created',
      },
      {
        resource: {
          kind: 'user_scenario_preferences',
          scenarioId,
          userId: registeredId,
        },
        status: 'created',
      },
    ]);
  });
});
