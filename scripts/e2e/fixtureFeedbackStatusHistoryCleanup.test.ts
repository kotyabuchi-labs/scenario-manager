import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanupFixture } from '../../e2e/fixtures/fixtureCleanup';
import { fixtureManifestSchema } from '../../e2e/fixtures/fixtureSchema';
import { feedback } from './fixtures/environment/feedbackCleanup';
import {
  createStatusHistoryCleanupFixture,
  foreignFeedbackId,
  statusHistory,
} from './fixtures/environment/feedbackStatusHistoryCleanup';
import { user } from './fixtures/environment/fixtureCleanup';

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
const setup = () => {
  const value = createStatusHistoryCleanupFixture();
  mocks.createClient.mockReturnValue(value.client);
  return value;
};

describe('運営が状態を変えた履歴を後始末する', () => {
  it('所有のフィードバックの履歴をjournal保存し、投票・コメントのあと・フィードバックより先にexact削除する', async () => {
    const value = setup();
    expect((await cleanupFixture(value.connection, value.journal)).status).toBe(
      'complete',
    );
    expect(value.journal.reserve).toHaveBeenCalledWith(statusHistory);
    expect(value.journal.record).toHaveBeenCalledWith(statusHistory);
    expect(value.rows.get('feedback_status_history')).toEqual([]);
    const history = value.deleted.indexOf('feedback_status_history');
    expect(value.deleted.indexOf('feedback_comments')).toBeLessThan(history);
    expect(value.deleted.indexOf('feedback_votes')).toBeLessThan(history);
    expect(history).toBeLessThan(value.deleted.indexOf('feedbacks'));
    expect(history).toBeLessThan(value.deleted.indexOf('users'));
    expect(value.observed).toContainEqual({
      table: 'feedback_status_history',
      filters: {
        feedback_id: feedback.id,
        changed_at: statusHistory.changedAt,
      },
      deleting: true,
    });
    expect(
      fixtureManifestSchema.safeParse(value.journal.snapshot()).success,
    ).toBe(true);
  });

  it('変えた人が所有の利用者でも、別caseのフィードバックの履歴は消さず利用者を保護する', async () => {
    const value = setup();
    value.rows.set('feedback_status_history', [
      {
        feedback_id: foreignFeedbackId,
        status: 'IN_PROGRESS',
        changed_at: statusHistory.changedAt,
        changed_by: user.id,
      },
    ]);
    const result = await cleanupFixture(value.connection, value.journal);
    expect(result.status).toBe('incomplete');
    expect(
      result.issues.some((issue) => issue.code === 'OWNERSHIP_MISMATCH'),
    ).toBe(true);
    expect(value.deleted).not.toContain('feedback_status_history');
    expect(value.deleted).not.toContain('users');
    expect(value.rows.get('feedback_status_history')).toHaveLength(1);
  });

  it('変えた人が退会して空になった履歴も、所有のフィードバックの下なら消す', async () => {
    const value = setup();
    value.rows.set('feedback_status_history', [
      {
        feedback_id: feedback.id,
        status: 'IN_PROGRESS',
        changed_at: statusHistory.changedAt,
        changed_by: null,
      },
    ]);
    expect((await cleanupFixture(value.connection, value.journal)).status).toBe(
      'complete',
    );
    expect(value.journal.record).toHaveBeenCalledWith({
      ...statusHistory,
      changedBy: null,
    });
    expect(value.rows.get('feedback_status_history')).toEqual([]);
  });

  it('manifestは履歴のフィードバックを同じcaseの所有IDに限る', () => {
    const value = setup();
    const snapshot = value.journal.snapshot();
    const parse = (feedbackId: string) =>
      fixtureManifestSchema.safeParse({
        ...snapshot,
        resources: [
          ...snapshot.resources,
          {
            resource: { ...statusHistory, feedbackId },
            status: 'created',
          },
        ],
      }).success;
    expect(parse(feedback.id)).toBe(true);
    expect(parse(foreignFeedbackId)).toBe(false);
  });
});
