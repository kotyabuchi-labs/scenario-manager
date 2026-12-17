import { afterEach, describe, expect, it, vi } from 'vitest';

import { createNotificationActors } from '../../e2e/fixtures/actors';
import { fixtureResourceKey } from '../../e2e/fixtures/fixtureSchema';
import { createNotificationFixture } from '../../e2e/fixtures/notification';
import { fixtureContext, mockFixtureApi } from './fixtures/fixtureApi';

afterEach(() => vi.unstubAllGlobals());

/** actorの6人分（auth-userとusers）の資源の数。 */
const ACTOR_RESOURCES = 12;

const fixture = async () => {
  const context = fixtureContext(0, 'notification');
  const api = mockFixtureApi(context.events);
  const actors = await createNotificationActors(
    context.connection,
    context.journal,
  );
  return { ...context, api, actors };
};

/** fixtureが作った資源は、どれもreserve→作成の要求→recordの順になっている。 */
const expectReservedBeforeCreated = (
  resources: ReturnType<
    Awaited<ReturnType<typeof fixture>>['journal']['snapshot']
  >['resources'],
  events: string[],
) => {
  for (const { resource, status } of resources) {
    expect(status).toBe('created');
    const key = fixtureResourceKey(resource);
    const reserve = events.indexOf(`reserve:${key}`);
    expect(reserve).toBeGreaterThanOrEqual(0);
    expect(events.slice(reserve + 1, reserve + 3)).toEqual([
      `request:/rest/v1/${resource.kind}`,
      `record:${key}`,
    ]);
  }
};

describe('case所有の通知fixture', () => {
  it('既定では募集中のセッションに作成者・キーパー・確定したPLAYERだけを作り、フィードバックは作らない', async () => {
    const { connection, journal, actors, api, events } = await fixture();
    const result = await createNotificationFixture(connection, journal, actors);
    expect(api.rows.get('game_sessions')).toEqual([
      expect.objectContaining({
        game_session_id: result.session.sessionId,
        scenario_id: result.session.scenarioId,
        created_by_id: actors['creator-only'].identity.appUserId,
        keeper_id: actors['keeper-only'].identity.appUserId,
        session_phase: 'RECRUITING',
        schedule_phase: 'ADJUSTING',
        schedule_confirmed_at: null,
      }),
    ]);
    expect(api.rows.get('session_participants')).toEqual([
      expect.objectContaining({
        user_id: actors['creator-only'].identity.appUserId,
        participant_type: 'SPECTATOR',
        participant_status: 'CONFIRMED',
      }),
      expect.objectContaining({
        user_id: actors['keeper-only'].identity.appUserId,
        participant_type: 'KEEPER',
        participant_status: 'CONFIRMED',
      }),
      expect.objectContaining({
        user_id: actors['confirmed-player'].identity.appUserId,
        participant_type: 'PLAYER',
        participant_status: 'CONFIRMED',
        character_sheet_url: null,
      }),
    ]);
    expect(result.feedback).toBeNull();
    for (const table of [
      'game_schedule_time_blocks',
      'feedbacks',
      'feedback_votes',
      'feedback_comments',
    ])
      expect(api.rows.has(table)).toBe(false);
    const seeded = journal.snapshot().resources.slice(ACTOR_RESOURCES);
    expect(seeded.map(({ resource }) => resource.kind)).toEqual([
      'scenarios',
      'game_sessions',
      'session_participants',
      'session_participants',
      'session_participants',
    ]);
    expectReservedBeforeCreated(seeded, events);
  });

  it('申請中の参加者・確定した日程・PLAYERのキャラシを指定どおりに作る', async () => {
    const { connection, journal, actors, api, events } = await fixture();
    const result = await createNotificationFixture(
      connection,
      journal,
      actors,
      {
        session: {
          phase: 'PREPARATION',
          scheduleConfirmed: true,
          pendingApplicant: true,
          characterSheetUrl: 'https://example.com/sheet',
        },
      },
    );
    expect(api.rows.get('game_sessions')).toEqual([
      expect.objectContaining({
        session_phase: 'PREPARATION',
        schedule_phase: 'CONFIRMED',
        schedule_date: result.session.timeBlock?.startAt,
        schedule_confirmed_at: expect.any(String),
      }),
    ]);
    expect(api.rows.get('game_schedule_time_blocks')).toEqual([
      expect.objectContaining({
        session_id: result.session.sessionId,
        created_by: actors['creator-only'].identity.appUserId,
        start_at: result.session.timeBlock?.startAt,
        end_at: result.session.timeBlock?.endAt,
        block_order: 1,
      }),
    ]);
    expect(api.rows.get('session_participants')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          user_id: actors['confirmed-player'].identity.appUserId,
          character_sheet_url: 'https://example.com/sheet',
        }),
        expect.objectContaining({
          user_id: actors.applicant.identity.appUserId,
          participant_type: 'PLAYER',
          participant_status: 'PENDING',
          applied_at: expect.any(String),
        }),
      ]),
    );
    expectReservedBeforeCreated(
      journal.snapshot().resources.slice(ACTOR_RESOURCES),
      events,
    );
  });

  it('作成者のフィードバックに、指定した状態・第三者の投票・運営の公式コメントを作る', async () => {
    const { connection, journal, actors, api, events } = await fixture();
    const result = await createNotificationFixture(
      connection,
      journal,
      actors,
      {
        feedback: { status: 'IN_PROGRESS', vote: true, officialComment: true },
      },
    );
    const feedbackId = result.feedback?.feedbackId;
    expect(api.rows.get('feedbacks')).toEqual([
      expect.objectContaining({
        feedback_id: feedbackId,
        user_id: actors['creator-only'].identity.appUserId,
        status: 'IN_PROGRESS',
      }),
    ]);
    expect(api.rows.get('feedback_votes')).toEqual([
      {
        feedback_id: feedbackId,
        user_id: actors.outsider.identity.appUserId,
      },
    ]);
    expect(api.rows.get('feedback_comments')).toEqual([
      expect.objectContaining({
        comment_id: result.feedback?.commentId,
        feedback_id: feedbackId,
        user_id: actors.moderator.identity.appUserId,
        is_official: true,
      }),
    ]);
    expectReservedBeforeCreated(
      journal.snapshot().resources.slice(ACTOR_RESOURCES),
      events,
    );
  });

  it('RPCで作るcaseでは、シナリオもセッションも作らず、RPCが作る行のIDだけをreserveして、呼んだ後にrecordする', async () => {
    const { connection, journal, actors, api } = await fixture();
    const result = await createNotificationFixture(
      connection,
      journal,
      actors,
      {
        session: 'reserve-for-rpc',
      },
    );
    for (const table of ['scenarios', 'game_sessions', 'session_participants'])
      expect(api.rows.has(table)).toBe(false);
    const reserved = journal.snapshot().resources.slice(ACTOR_RESOURCES);
    expect(reserved).toEqual([
      {
        resource: {
          kind: 'game_sessions',
          id: result.session.sessionId,
          createdBy: actors['creator-only'].identity.appUserId,
        },
        status: 'reserved',
      },
      {
        resource: {
          kind: 'session_participants',
          sessionId: result.session.sessionId,
          userId: actors['creator-only'].identity.appUserId,
        },
        status: 'reserved',
      },
      {
        resource: {
          kind: 'session_participants',
          sessionId: result.session.sessionId,
          userId: actors['confirmed-player'].identity.appUserId,
        },
        status: 'reserved',
      },
    ]);
    expect(result.session.scenarioId).toBeNull();
    expect(result.session.invitedId).toBe(
      actors['confirmed-player'].identity.appUserId,
    );
    // RPCが作る行を、mockのDBに入れておく。
    api.rows.set('game_sessions', [
      {
        game_session_id: result.session.sessionId,
        created_by_id: actors['creator-only'].identity.appUserId,
      },
    ]);
    api.rows.set(
      'session_participants',
      [actors['creator-only'], actors['confirmed-player']].map((actor) => ({
        session_id: result.session.sessionId,
        user_id: actor.identity.appUserId,
      })),
    );
    await result.session.recordCreated();
    expect(
      journal
        .snapshot()
        .resources.slice(ACTOR_RESOURCES)
        .map(({ status }) => status),
    ).toEqual(['created', 'created', 'created']);
  });

  it('RPCが行を作っていなければ、recordせずに止める', async () => {
    const { connection, journal, actors } = await fixture();
    const result = await createNotificationFixture(
      connection,
      journal,
      actors,
      {
        session: 'reserve-for-rpc',
      },
    );
    await expect(result.session.recordCreated()).rejects.toThrow(
      'RPCが作った行',
    );
    expect(
      journal
        .snapshot()
        .resources.slice(ACTOR_RESOURCES)
        .map(({ status }) => status),
    ).toEqual(['reserved', 'reserved', 'reserved']);
  });

  it.each([
    'other-lease',
    'role-swap',
    'same-user',
  ])('%sのactorまたはjournalを作成前に拒否する', async (fault) => {
    const { connection, journal, actors, api } = await fixture();
    if (fault === 'other-lease')
      journal.owner.lease = {
        ...journal.owner.lease,
        ownerNonce: '00000000-0000-4000-8000-000000000001',
      };
    if (fault === 'role-swap') actors.moderator = actors.outsider;
    if (fault === 'same-user')
      actors.moderator.identity = {
        ...actors.outsider.identity,
        kind: 'moderator',
      };
    const before = api.requests.length;
    await expect(
      createNotificationFixture(connection, journal, actors),
    ).rejects.toThrow(fault === 'other-lease' ? 'journal' : 'actor');
    expect(api.requests).toHaveLength(before);
  });

  it('参加者の作成に失敗したら、cleanupが追える予約キーを残して止める', async () => {
    const { connection, journal, actors, api } = await fixture();
    api.controls.intercept = (request) =>
      request.method === 'POST' &&
      request.url.pathname === '/rest/v1/session_participants' &&
      request.body.participant_status === 'PENDING'
        ? api.json({ message: 'private seed failure' }, 400)
        : undefined;
    await expect(
      createNotificationFixture(connection, journal, actors, {
        session: { pendingApplicant: true },
      }),
    ).rejects.toThrow('参加者の作成に失敗');
    expect(journal.snapshot().resources.at(-1)).toEqual({
      resource: {
        kind: 'session_participants',
        sessionId: api.rows.get('game_sessions')?.[0]?.game_session_id,
        userId: actors.applicant.identity.appUserId,
      },
      status: 'reserved',
    });
  });
});
