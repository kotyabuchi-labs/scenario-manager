import { afterEach, describe, expect, it, vi } from 'vitest';

import { createCaseActors } from '../../e2e/fixtures/actors';
import {
  fixtureManifestSchema,
  fixtureResourceKey,
  scenarioSearchTagName,
} from '../../e2e/fixtures/fixtureSchema';
import {
  createScenarioSearchFixture,
  SEARCH_SYSTEMS,
} from '../../e2e/fixtures/scenarioSearch';
import { fixtureContext, mockFixtureApi } from './fixtures/fixtureApi';

afterEach(() => vi.unstubAllGlobals());

const fixture = async () => {
  const context = fixtureContext(0, 'scenario-search');
  const api = mockFixtureApi(context.events);
  const actors = await createCaseActors(context.connection, context.journal);
  const actorResources = context.journal.snapshot().resources.length;
  return { ...context, api, actors, actorResources };
};

describe('case所有のシナリオ検索fixture', () => {
  it('書いた順に新しくなるシナリオと、タグ・利用者の設定行を作り、作る前に所有を記録する', async () => {
    const { connection, journal, actors, api, events, actorResources } =
      await fixture();
    const result = await createScenarioSearchFixture(
      connection,
      journal,
      actors,
      [
        { name: '一つ目', tags: ['探索'], likedBy: ['outsider'] },
        { name: '二つ目', system: 'b', tags: ['探索'], min_player: 3 },
      ],
    );
    const rows = api.rows.get('scenarios') ?? [];
    expect(rows).toEqual([
      expect.objectContaining({
        name: '一つ目',
        scenario_system_id: SEARCH_SYSTEMS.a.systemId,
        created_by_id: actors['creator-only'].identity.appUserId,
      }),
      expect.objectContaining({
        name: '二つ目',
        scenario_system_id: SEARCH_SYSTEMS.b.systemId,
        min_player: 3,
      }),
    ]);
    const [first, second] = rows;
    expect(String(first?.created_at) < String(second?.created_at)).toBe(true);
    expect(String(first?.scenario_id) < String(second?.scenario_id)).toBe(true);
    expect([...result.nameById]).toEqual([
      [first?.scenario_id, '一つ目'],
      [second?.scenario_id, '二つ目'],
    ]);
    expect(result.tags).toEqual([
      {
        tagId: result.tag('探索').tagId,
        name: scenarioSearchTagName(journal.ownerTag, '探索'),
      },
    ]);
    expect(api.rows.get('scenario_tags')).toHaveLength(2);
    expect(api.rows.get('user_scenario_preferences')).toEqual([
      expect.objectContaining({
        scenario_id: first?.scenario_id,
        user_id: actors.outsider.identity.appUserId,
        is_like: true,
        is_played: false,
      }),
    ]);
    const owned = journal.snapshot().resources.slice(actorResources);
    expect(owned).toHaveLength(6);
    for (const { resource, status } of owned) {
      expect(status).toBe('created');
      const key = fixtureResourceKey(resource);
      const reserve = events.indexOf(`reserve:${key}`);
      expect(events.slice(reserve, reserve + 3)).toEqual([
        `reserve:${key}`,
        `request:/rest/v1/${resource.kind}`,
        `record:${key}`,
      ]);
    }
  });

  it('関連セッションを、作成者のものとして参加者の行と一緒に作る', async () => {
    const { connection, journal, actors, api, actorResources } =
      await fixture();
    await createScenarioSearchFixture(connection, journal, actors, [
      {
        name: '一つ目',
        sessions: [
          {
            session_name: '限定',
            visibility: 'FOLLOWERS_ONLY',
            participants: [
              { user: 'keeper-only', type: 'KEEPER', status: 'CONFIRMED' },
              { user: 'outsider', type: 'PLAYER', status: 'WITHDRAWN' },
            ],
          },
          { session_name: 'GMなし', participants: [] },
        ],
      },
    ]);
    const scenarioId = api.rows.get('scenarios')?.[0]?.scenario_id;
    const creatorId = actors['creator-only'].identity.appUserId;
    const keeperId = actors['keeper-only'].identity.appUserId;
    const sessions = api.rows.get('game_sessions') ?? [];
    expect(sessions).toEqual([
      expect.objectContaining({
        scenario_id: scenarioId,
        session_name: '限定',
        visibility: 'FOLLOWERS_ONLY',
        created_by_id: creatorId,
        keeper_id: keeperId,
      }),
      expect.objectContaining({
        session_name: 'GMなし',
        visibility: 'PUBLIC',
        session_phase: 'RECRUITING',
        keeper_id: null,
      }),
    ]);
    expect(api.rows.get('session_participants')).toEqual([
      {
        session_id: sessions[0]?.game_session_id,
        user_id: keeperId,
        participant_type: 'KEEPER',
        participant_status: 'CONFIRMED',
      },
      {
        session_id: sessions[0]?.game_session_id,
        user_id: actors.outsider.identity.appUserId,
        participant_type: 'PLAYER',
        participant_status: 'WITHDRAWN',
      },
    ]);
    expect(
      journal
        .snapshot()
        .resources.slice(actorResources)
        .map(({ resource, status }) => [resource.kind, status]),
    ).toEqual([
      ['scenarios', 'created'],
      ['game_sessions', 'created'],
      ['session_participants', 'created'],
      ['session_participants', 'created'],
      ['game_sessions', 'created'],
    ]);
  });

  it('関連セッションに、確定した日程の枠と参加者のスケジュールを付ける', async () => {
    const { connection, journal, actors, api, actorResources } =
      await fixture();
    const first = {
      start_at: '2030-06-15T11:00:00.000Z',
      end_at: '2030-06-15T14:00:00.000Z',
    };
    const second = {
      start_at: '2030-06-16T11:00:00.000Z',
      end_at: '2030-06-16T14:00:00.000Z',
    };
    const { sessionIdByName } = await createScenarioSearchFixture(
      connection,
      journal,
      actors,
      [
        {
          name: '一つ目',
          sessions: [
            {
              session_name: '確定',
              schedule_phase: 'CONFIRMED',
              schedule_date: first.start_at,
              participants: [],
              scheduleBlocks: [first, second],
              availability: [{ user: 'outsider', ...second }],
            },
          ],
        },
      ],
    );
    const sessionId = api.rows.get('game_sessions')?.[0]?.game_session_id;
    expect(sessionIdByName).toEqual(new Map([['確定', sessionId]]));
    expect(api.rows.get('game_sessions')).toEqual([
      expect.objectContaining({
        schedule_phase: 'CONFIRMED',
        schedule_date: first.start_at,
      }),
    ]);
    const createdBy = actors['creator-only'].identity.appUserId;
    expect(api.rows.get('game_schedule_time_blocks')).toEqual(
      [first, second].map((range, index) =>
        expect.objectContaining({
          ...range,
          session_id: sessionId,
          block_order: index + 1,
          created_by: createdBy,
        }),
      ),
    );
    expect(api.rows.get('session_availability_time_blocks')).toEqual([
      expect.objectContaining({
        ...second,
        session_id: sessionId,
        user_id: actors.outsider.identity.appUserId,
      }),
    ]);
    expect(
      journal
        .snapshot()
        .resources.slice(actorResources)
        .map(({ resource, status }) => [resource.kind, status]),
    ).toEqual([
      ['scenarios', 'created'],
      ['game_sessions', 'created'],
      ['game_schedule_time_blocks', 'created'],
      ['game_schedule_time_blocks', 'created'],
      ['session_availability_time_blocks', 'created'],
    ]);
  });

  it('同じ名前のシナリオと、対象の無い検索を作る前に拒否する', async () => {
    const { connection, journal, actors, api } = await fixture();
    for (const seeds of [[], [{ name: '同じ' }, { name: '同じ' }]])
      await expect(
        createScenarioSearchFixture(connection, journal, actors, seeds),
      ).rejects.toThrow('1件以上を重ならない名前');
    expect(api.rows.has('scenarios')).toBe(false);
  });

  it('作成の失敗では所有の予約を残し、DBのエラーの本文を載せない', async () => {
    const { connection, journal, actors, api } = await fixture();
    api.controls.intercept = ({ url, method }) =>
      method === 'POST' && url.pathname === '/rest/v1/scenarios'
        ? api.json({ code: '23505', message: '秘密の値' }, 409)
        : undefined;
    await expect(
      createScenarioSearchFixture(connection, journal, actors, [
        { name: '一つ目' },
      ]),
    ).rejects.toThrow(/（scenarios status=409 code=23505）。$/);
    expect(journal.snapshot().resources.at(-1)).toMatchObject({
      resource: { kind: 'scenarios' },
      status: 'reserved',
    });
  });

  it('タグは、統合テストで所有の印を持つ名前だけを記録できる', async () => {
    const { journal } = await fixture();
    const manifest = (project: string, name: string) => ({
      ...journal.snapshot(),
      owner: { ...journal.owner, project },
      resources: [
        {
          resource: { kind: 'tags', id: '01T00000000000000000000001', name },
          status: 'created',
        },
      ],
    });
    const own = scenarioSearchTagName(journal.ownerTag, '探索');
    const accepts = (project: string, name: string) =>
      fixtureManifestSchema.safeParse(manifest(project, name)).success;
    expect(accepts('integration', own)).toBe(true);
    expect(accepts('integration', '探索')).toBe(false);
    expect(
      accepts('integration', scenarioSearchTagName('0'.repeat(64), '探索')),
    ).toBe(false);
    expect(accepts('desktop', own)).toBe(false);
  });
});
