import { afterEach, describe, expect, it, vi } from 'vitest';

import { createNotificationInboxActors } from '../../e2e/fixtures/actors';
import { linkFixtureDiscord } from '../../e2e/fixtures/discordIdentity';
import { fixtureResourceKey } from '../../e2e/fixtures/fixtureSchema';
import { createNotificationInboxFixture } from '../../e2e/fixtures/notificationInbox';
import { fixtureContext, mockFixtureApi } from './fixtures/fixtureApi';

// 連携の記録は専用 DB のコンテナーへ直接書くので、ここでは呼ばれたことだけを見る
vi.mock('../../e2e/fixtures/discordIdentity', () => ({
  linkFixtureDiscord: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

/** actorの2人分（auth-userとusers）の資源の数。 */
const ACTOR_RESOURCES = 4;
const MINUTE = 60_000;

const fixture = async () => {
  const context = fixtureContext(0, 'notification-inbox');
  const api = mockFixtureApi(context.events);
  const actors = await createNotificationInboxActors(
    context.connection,
    context.journal,
  );
  return { ...context, api, actors };
};

describe('受け手あての通知を並べるisolatedのfixture', () => {
  it('キーパーのセッションを対象に、指定した種類・既読・時刻の通知を受け手あてに作る', async () => {
    const { connection, journal, actors, api, events } = await fixture();
    const result = await createNotificationInboxFixture(
      connection,
      journal,
      actors,
      {
        notifications: [
          { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 5 },
          { type: 'DATE_CONFIRMED', isRead: true, minutesAgo: 60 * 30 },
        ],
      },
    );
    const after = Date.now();
    const keeper = actors['keeper-only'].identity.appUserId;
    const applicant = actors.applicant.identity.appUserId;
    expect(linkFixtureDiscord).toHaveBeenCalledExactlyOnceWith(
      connection,
      actors.applicant.identity.authUserId,
    );
    expect(api.rows.get('game_sessions')).toEqual([
      expect.objectContaining({
        game_session_id: result.sessionId,
        created_by_id: keeper,
        keeper_id: keeper,
      }),
    ]);
    expect(api.rows.has('session_participants')).toBe(false);
    const rows = api.rows.get('notifications') ?? [];
    expect(rows).toEqual([
      expect.objectContaining({
        notification_id: result.notifications[0]?.id,
        recipient_id: applicant,
        actor_id: keeper,
        type: 'APPLICATION_APPROVED',
        session_id: result.sessionId,
        is_read: false,
      }),
      expect.objectContaining({
        notification_id: result.notifications[1]?.id,
        type: 'DATE_CONFIRMED',
        is_read: true,
      }),
    ]);
    const ages = rows.map((row) => after - Date.parse(String(row.created_at)));
    expect(ages[0]).toBeGreaterThanOrEqual(5 * MINUTE);
    expect(ages[0]).toBeLessThan(6 * MINUTE);
    expect(ages[1]).toBeGreaterThanOrEqual(30 * 60 * MINUTE);

    const resources = journal.snapshot().resources.slice(ACTOR_RESOURCES);
    expect(resources.map(({ resource }) => resource.kind)).toEqual([
      'scenarios',
      'game_sessions',
      'notifications',
      'notifications',
    ]);
    for (const { resource, status } of resources) {
      expect(status).toBe('created');
      const key = fixtureResourceKey(resource);
      const reserve = events.indexOf(`reserve:${key}`);
      expect(events.slice(reserve + 1, reserve + 3)).toEqual([
        `request:/rest/v1/${resource.kind}`,
        `record:${key}`,
      ]);
    }
  });

  it('フィードバックの状態の通知は、受け手の投稿を1件だけ作って対象にする', async () => {
    const { connection, journal, actors, api } = await fixture();
    await createNotificationInboxFixture(connection, journal, actors, {
      notifications: [
        { type: 'FEEDBACK_STATUS_CHANGED', isRead: false, minutesAgo: 5 },
        { type: 'FEEDBACK_STATUS_CHANGED', isRead: true, minutesAgo: 10 },
      ],
    });
    const applicant = actors.applicant.identity.appUserId;
    const feedbacks = api.rows.get('feedbacks') ?? [];
    expect(feedbacks).toEqual([
      expect.objectContaining({ user_id: applicant }),
    ]);
    const rows = api.rows.get('notifications') ?? [];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({
        recipient_id: applicant,
        type: 'FEEDBACK_STATUS_CHANGED',
        feedback_id: feedbacks[0]?.feedback_id,
        feedback_status: 'IN_PROGRESS',
      });
      expect(row).not.toHaveProperty('session_id');
    }
    expect(
      journal
        .snapshot()
        .resources.slice(ACTOR_RESOURCES)
        .map(({ resource }) => resource.kind),
    ).toEqual([
      'scenarios',
      'game_sessions',
      'feedbacks',
      'notifications',
      'notifications',
    ]);
  });

  it('同じ分を指定した通知は、並べた順に新しいものとして作成日時が決まる', async () => {
    const { connection, journal, actors, api } = await fixture();
    await createNotificationInboxFixture(connection, journal, actors, {
      notifications: [
        { type: 'APPLICATION_APPROVED', isRead: false, minutesAgo: 10 },
        { type: 'DATE_CONFIRMED', isRead: false, minutesAgo: 10 },
        { type: 'PARTICIPANT_ADDED', isRead: false, minutesAgo: 10 },
      ],
    });
    const times = (api.rows.get('notifications') ?? []).map((row) =>
      Date.parse(String(row.created_at)),
    );
    expect(times).toHaveLength(3);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(new Set(times).size).toBe(3);
  });

  it('テストの途中で、受け手あての通知を1件足してjournalに記録する', async () => {
    const { connection, journal, actors, api } = await fixture();
    const result = await createNotificationInboxFixture(
      connection,
      journal,
      actors,
    );
    expect(api.rows.has('notifications')).toBe(false);
    const added = await result.addNotification({
      type: 'PARTICIPANT_ADDED',
      isRead: false,
      minutesAgo: 0,
    });
    expect(api.rows.get('notifications')).toEqual([
      expect.objectContaining({
        notification_id: added.id,
        recipient_id: actors.applicant.identity.appUserId,
        type: 'PARTICIPANT_ADDED',
      }),
    ]);
    expect(journal.snapshot().resources.at(-1)).toEqual({
      resource: {
        kind: 'notifications',
        id: added.id,
        recipientId: actors.applicant.identity.appUserId,
        actorId: actors['keeper-only'].identity.appUserId,
      },
      status: 'created',
    });
  });

  it.each([
    ['negative-age', -1],
    ['fractional-age', 1.5],
  ])('%sの通知は作る前に拒否する', async (_, minutesAgo) => {
    const { connection, journal, actors, events } = await fixture();
    const sent = events.length;
    await expect(
      createNotificationInboxFixture(connection, journal, actors, {
        notifications: [{ type: 'DATE_CONFIRMED', isRead: false, minutesAgo }],
      }),
    ).rejects.toThrow();
    expect(
      events.slice(sent).some((event) => event.startsWith('request:')),
    ).toBe(false);
  });

  it('受け手とキーパーが同じ利用者なら作る前に拒否する', async () => {
    const { connection, journal, actors, events } = await fixture();
    const sent = events.length;
    // 種類はキーパーのまま、利用者だけを受け手と同じにする。
    const same = {
      ...actors,
      'keeper-only': {
        ...actors.applicant,
        identity: {
          ...actors.applicant.identity,
          kind: 'keeper-only' as const,
        },
      },
    };
    await expect(
      createNotificationInboxFixture(connection, journal, same),
    ).rejects.toThrow('actor');
    expect(
      events.slice(sent).some((event) => event.startsWith('request:')),
    ).toBe(false);
  });
});
