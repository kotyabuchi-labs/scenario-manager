import { afterEach, describe, expect, it, vi } from 'vitest';

import { createScenarioCreateActors } from '../../e2e/fixtures/actors';
import { createScenarioCreateFixture } from '../../e2e/fixtures/scenarioCreate';
import { fixtureContext, mockFixtureApi } from './fixtures/fixtureApi';

afterEach(() => vi.unstubAllGlobals());

/** actorの1人分（auth-userとusers）の資源の数。 */
const ACTOR_RESOURCES = 2;

describe('シナリオの登録画面のisolatedのfixture', () => {
  it('タグを所有してから渡し、別の環境のjournalは拒否する', async () => {
    const { connection, journal, events } = fixtureContext();
    const api = mockFixtureApi(events);
    const actors = await createScenarioCreateActors(connection, journal);
    const { tagName } = await createScenarioCreateFixture(
      connection,
      journal,
      actors,
    );
    const [tag] = api.rows.get('tags') ?? [];
    expect(tag).toEqual(expect.objectContaining({ name: tagName }));
    expect(journal.snapshot().resources.slice(ACTOR_RESOURCES)).toEqual([
      {
        resource: { kind: 'tags', id: tag?.tag_id, name: tagName },
        status: 'created',
      },
    ]);

    await expect(
      createScenarioCreateFixture(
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
