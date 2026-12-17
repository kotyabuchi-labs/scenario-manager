import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanupFixture } from '../../e2e/fixtures/fixtureCleanup';
import { fixtureManifestSchema } from '../../e2e/fixtures/fixtureSchema';
import { user } from './fixtures/environment/fixtureCleanup';
import {
  createNotificationCleanupFixture,
  feedbackNotification,
  foreignUserId,
  sessionNotification,
} from './fixtures/environment/notificationCleanup';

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
  const value = createNotificationCleanupFixture();
  mocks.createClient.mockReturnValue(value.client);
  return value;
};
const notificationRows = (value: ReturnType<typeof setup>) => {
  const rows = value.rows.get('notifications');
  if (!rows) throw new Error('fixture不足');
  return rows;
};

describe('トリガーが作った通知を後始末する', () => {
  it('所有のセッション・フィードバック・利用者の通知をjournal保存してから、どの親よりも先にexact削除する', async () => {
    const value = setup();
    expect((await cleanupFixture(value.connection, value.journal)).status).toBe(
      'complete',
    );
    for (const notification of [sessionNotification, feedbackNotification]) {
      expect(value.journal.reserve).toHaveBeenCalledWith(notification);
      expect(value.journal.record).toHaveBeenCalledWith(notification);
    }
    expect(notificationRows(value)).toEqual([]);
    const lastNotification = value.deleted.lastIndexOf('notifications');
    for (const parent of ['game_sessions', 'feedbacks', 'users'])
      expect(lastNotification).toBeLessThan(value.deleted.indexOf(parent));
    expect(value.observed).toContainEqual({
      table: 'notifications',
      filters: {
        notification_id: sessionNotification.id,
        recipient_id: user.id,
      },
      deleting: true,
    });
    expect(
      fixtureManifestSchema.safeParse(value.journal.snapshot()).success,
    ).toBe(true);
  });

  it('操作した人が所有の利用者でも、受け手が別caseの通知は消さず利用者を保護する', async () => {
    const value = setup();
    value.rows.set('notifications', [
      {
        notification_id: sessionNotification.id,
        recipient_id: foreignUserId,
        actor_id: user.id,
        session_id: null,
        feedback_id: null,
      },
    ]);
    const result = await cleanupFixture(value.connection, value.journal);
    // 受け手が別のcaseなので消さず、操作した人の利用者も残す。
    expect(result.status).toBe('incomplete');
    expect(
      result.issues.some((issue) => issue.code === 'OWNERSHIP_MISMATCH'),
    ).toBe(true);
    expect(value.deleted).not.toContain('notifications');
    expect(value.deleted).not.toContain('users');
  });

  it('受け手が別のcaseの通知は、セッションの下にあっても消さずセッションを保護する', async () => {
    const value = setup();
    const rows = notificationRows(value);
    if (!rows[0]) throw new Error('fixture不足');
    rows[0].recipient_id = foreignUserId;
    const result = await cleanupFixture(value.connection, value.journal);
    expect(result.status).toBe('incomplete');
    expect(value.deleted).not.toContain('game_sessions');
    expect(rows.some((row) => row.recipient_id === foreignUserId)).toBe(true);
  });

  it('通知の一覧を取れなければ、親を保護する', async () => {
    const value = setup();
    value.discoveryErrors.add('notifications');
    const result = await cleanupFixture(value.connection, value.journal);
    expect(result.status).toBe('incomplete');
    expect(value.deleted).not.toContain('game_sessions');
    expect(value.deleted).not.toContain('feedbacks');
    expect(value.deleted).not.toContain('users');
  });

  it('通知の受け手を同caseの所有IDに限る', () => {
    const value = setup();
    value.manifest.resources.push({
      resource: { ...sessionNotification, recipientId: foreignUserId },
      status: 'reserved',
    });
    expect(fixtureManifestSchema.safeParse(value.manifest).success).toBe(false);
    value.manifest.resources.pop();
    value.manifest.resources.push({
      resource: sessionNotification,
      status: 'reserved',
    });
    expect(fixtureManifestSchema.safeParse(value.manifest).success).toBe(true);
  });
});
