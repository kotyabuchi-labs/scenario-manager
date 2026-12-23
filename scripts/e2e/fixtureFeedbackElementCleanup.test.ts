import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanupFixture } from '../../e2e/fixtures/fixtureCleanup';
import { fixtureManifestSchema } from '../../e2e/fixtures/fixtureSchema';
import { feedback } from './fixtures/environment/feedbackCleanup';
import { createCleanupFixture } from './fixtures/environment/fixtureCleanup';

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  assertConnection: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
vi.mock('./environmentCredentials', () => ({
  assertFixtureConnection: mocks.assertConnection,
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertConnection.mockReset();
});

const element = { kind: 'feedback_elements', feedbackId: feedback.id } as const;

/** 投稿の ID は Server Action が決めるので、投稿も要素も journal に予約されていない。 */
const setup = () => {
  const value = createCleanupFixture();
  value.rows.set('feedbacks', [
    { feedback_id: feedback.id, user_id: feedback.userId },
  ]);
  value.rows.set('feedback_elements', [{ feedback_id: feedback.id }]);
  mocks.createClient.mockReturnValue(value.client);
  return value;
};

describe('Server Action が作った投稿と要素を回収する', () => {
  it('所有userの投稿と、その投稿に付いた要素を見つけ、要素・投稿・userの順に消す', async () => {
    const value = setup();

    expect((await cleanupFixture(value.connection, value.journal)).status).toBe(
      'complete',
    );

    for (const child of [feedback, element]) {
      expect(value.journal.reserve).toHaveBeenCalledWith(child);
      expect(value.journal.record).toHaveBeenCalledWith(child);
    }
    const order = value.deleted.filter((table) =>
      ['feedback_elements', 'feedbacks', 'users'].includes(table),
    );
    expect(order.slice(0, 3)).toEqual([
      'feedback_elements',
      'feedbacks',
      'users',
    ]);
    expect(
      fixtureManifestSchema.safeParse(value.journal.snapshot()).success,
    ).toBe(true);
  });
});
