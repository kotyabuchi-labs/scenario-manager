import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFeedbackElementActors } from '../../e2e/fixtures/actors';
import { createFeedbackElementFixture } from '../../e2e/fixtures/feedbackElement';
import { fixtureContext, mockFixtureApi } from './fixtures/fixtureApi';

afterEach(() => vi.unstubAllGlobals());

/** actorの3人分（auth-userとusers）の資源の数。 */
const ACTOR_RESOURCES = 6;

describe('要素つきの投稿のisolatedのfixture', () => {
  it('投稿者の投稿に要素を1つ添えて所有し、別の環境のjournalは拒否する', async () => {
    const { connection, journal, events } = fixtureContext();
    const api = mockFixtureApi(events);
    const actors = await createFeedbackElementActors(connection, journal);
    const { feedbackId, title, element } = await createFeedbackElementFixture(
      connection,
      journal,
      actors,
    );
    const userId = actors['creator-only'].identity.appUserId;
    expect(api.rows.get('feedbacks')).toEqual([
      expect.objectContaining({
        feedback_id: feedbackId,
        user_id: userId,
        title,
      }),
    ]);
    expect(api.rows.get('feedback_elements')).toEqual([
      { feedback_id: feedbackId, has_image: true, ...element },
    ]);
    expect(journal.snapshot().resources.slice(ACTOR_RESOURCES)).toEqual([
      {
        resource: { kind: 'feedbacks', id: feedbackId, userId },
        status: 'created',
      },
      {
        resource: { kind: 'feedback_elements', feedbackId },
        status: 'created',
      },
    ]);

    await expect(
      createFeedbackElementFixture(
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
