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
});
