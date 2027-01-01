import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  env,
  failDeletionOf,
  installFakeBotWorld,
  SUBREQUEST_LIMIT,
} from '../../__tests__/fakeBotWorld';
import { log } from '../../__tests__/recordedLogger';
import worker, { SessionChannelsService } from '../../index';
import { CHANNEL_MAINTENANCE_CRON, EVERY_MINUTE_CRON } from '../../schedules';
import { slotsOf, storedChannel } from './storedChannel';

import { waitUntil } from 'cloudflare:workers';
import { toSnowflake } from '@/__tests__/helpers/snowflake';

vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));
vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});
// 絞り込みの条件まで確かめるため、本物のクライアントを使う。通信は偽の世界がすべて受ける
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

const RECORDS = 'session_discord_channels';
const SESSION = '01J00000000000000000000001';
const OTHER_SESSION = '01J00000000000000000000009';
const GM = '01J00000000000000000000002';
const GUILD = '100000000000000001';
/** 日本時間の昼。自動の削除はしない時間帯 */
const NOW = new Date('2026-12-09T03:00:00Z');
const minutesBefore = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60 * 1000).toISOString();

const names = (count: number, prefix = 'ch') =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`);

const recordRow = (overrides: Record<string, unknown> = {}) => ({
  session_id: SESSION,
  guild_id: GUILD,
  category_id: 'cat',
  category_name: '[日程調整中]卓A',
  channels: names(2).map((id) => storedChannel(id)),
  synced_members: { keepers: [], slots: slotsOf({}) },
  is_ready: true,
  delete_after: null,
  last_synced_at: null,
  created_at: '2026-12-01T00:00:00Z',
  deletion_requested_at: NOW.toISOString(),
  deletion_failed_at: null,
  ...overrides,
});

const channel = (id: string, parent: string | null) => ({
  id,
  name: id,
  parent_id: parent,
});

const install = (options: {
  records?: Record<string, unknown>[];
  channels?: ReturnType<typeof channel>[];
}) =>
  installFakeBotWorld({
    tables: {
      [RECORDS]: options.records ?? [recordRow()],
      game_sessions: [
        {
          game_session_id: SESSION,
          session_name: '新しい名前',
          session_phase: 'RECRUITING',
          schedule_phase: 'ADJUSTING',
          manager_ids: [GM],
          created_by_id: GM,
          max_participant_count: 1,
          remaining_seat_count: 1,
        },
      ],
    },
    guilds: {
      [GUILD]: options.channels ?? [
        channel('cat', null),
        ...names(2).map((id) => channel(id, 'cat')),
      ],
    },
  });

/** アプリが削除を頼んだ直後に呼ぶ口。裏で続く処理が終わるまで待つ */
const requestFromApp = async (sessionId = SESSION) => {
  await new SessionChannelsService({} as never, env).startRequestedDeletion(
    sessionId,
  );
  await vi.mocked(waitUntil).mock.lastCall?.[0];
};

const runCron = (cron: string) => {
  if (isNil(worker.scheduled)) throw new Error('scheduled が無い');
  return worker.scheduled({ cron } as never, env);
};

const at = (now: Date) => vi.useFakeTimers({ toFake: ['Date'], now });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('頼まれた削除: すぐに始める', () => {
  it(
    '昼でも、直前に投稿があっても、Bot が作ったチャンネルとカテゴリをすべて消し、記録も消す',
    { meta: { criteria: ['sessions.channel-delete.rule.removes-created'] } },
    async () => {
      at(NOW);
      const world = install({
        channels: [
          channel('cat', null),
          ...names(2).map((id) => ({
            ...channel(id, 'cat'),
            last_message_id: toSnowflake(NOW, 1),
          })),
        ],
      });
      await requestFromApp();
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([]);
    },
  );

  it(
    '利用者が自分で足したチャンネルは、同じカテゴリの中にあっても残す',
    { meta: { criteria: ['sessions.channel-delete.rule.keeps-added'] } },
    async () => {
      at(NOW);
      const world = install({
        channels: [
          channel('cat', null),
          ...names(2).map((id) => channel(id, 'cat')),
          channel('added', 'cat'),
          channel('outside', null),
        ],
      });
      await requestFromApp();
      expect(world.channelIds(GUILD)).toEqual(['added', 'outside']);
      expect(world.rows(RECORDS)).toEqual([]);
    },
  );

  it('削除を頼まれていないセッションと、ほかのセッションのチャンネルは消さない', async () => {
    at(NOW);
    const world = install({
      records: [
        recordRow({ deletion_requested_at: null }),
        recordRow({ session_id: OTHER_SESSION, category_id: 'other' }),
      ],
    });
    await requestFromApp();
    expect(world.channelIds(GUILD)).toHaveLength(3);
    expect(world.rows(RECORDS)).toHaveLength(2);
  });

  it('消している間に作り直された記録は、消し終えても、途中で止まっても変えない', async () => {
    for (const status of [200, 403, 500]) {
      at(NOW);
      const world = install({});
      const recreated = recordRow({
        category_id: 'new',
        channels: [storedChannel('new1')],
        deletion_requested_at: null,
      });
      world.intercept((call) => {
        if (call.method === 'DELETE' && call.path === '/channels/cat') {
          Object.assign(world.rows(RECORDS)[0] ?? {}, recreated);
        }
        return status === 200 ? null : failDeletionOf(['cat'], status)(call);
      });
      await requestFromApp();
      expect(world.rows(RECORDS)).toEqual([recreated]);
    }
  });

  it(
    '25個のチャンネルの削除が、外部への呼び出しの上限に収まる',
    { meta: { criteria: ['sessions.channel-delete.limit.requests#delete'] } },
    async () => {
      at(NOW);
      const ids = names(25);
      const world = install({
        records: [recordRow({ channels: ids.map((id) => storedChannel(id)) })],
        channels: [
          channel('cat', null),
          ...ids.map((id) => channel(id, 'cat')),
        ],
      });
      await requestFromApp();
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.calls.length).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
    },
  );
});

describe('頼まれた削除: 1分ごとの処理', () => {
  it(
    '一時的な失敗で残った分だけを、次の処理が続きから消す',
    { meta: { criteria: ['sessions.channel-delete.rule.converges#failure'] } },
    async () => {
      at(NOW);
      const world = install({});
      world.intercept(failDeletionOf(['ch2'], 500));
      await requestFromApp();
      expect(world.channelIds(GUILD)).toEqual(['cat', 'ch2']);
      expect(world.rows(RECORDS)).toEqual([
        expect.objectContaining({
          channels: [storedChannel('ch2')],
          deletion_requested_at: NOW.toISOString(),
        }),
      ]);

      world.intercept(() => null);
      world.calls.length = 0;
      at(new Date(NOW.getTime() + 60 * 1000));
      await runCron(EVERY_MINUTE_CRON);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([]);
      expect(world.calls.map(({ path }) => path)).not.toContain(
        '/channels/ch1',
      );
    },
  );

  it(
    '1回の処理に収まらない分は、頼まれたのが古いものから、次の処理が続きを消す',
    { meta: { criteria: ['sessions.channel-delete.rule.converges#budget'] } },
    async () => {
      at(NOW);
      const older = names(25, 'a');
      const newer = names(25, 'b');
      const world = install({
        records: [
          recordRow({
            session_id: OTHER_SESSION,
            category_id: 'cat-b',
            channels: newer.map((id) => storedChannel(id)),
            deletion_requested_at: minutesBefore(2),
          }),
          recordRow({
            category_id: 'cat-a',
            channels: older.map((id) => storedChannel(id)),
            deletion_requested_at: minutesBefore(3),
          }),
        ],
        channels: [
          channel('cat-a', null),
          channel('cat-b', null),
          ...older.map((id) => channel(id, 'cat-a')),
          ...newer.map((id) => channel(id, 'cat-b')),
        ],
      });
      await runCron(EVERY_MINUTE_CRON);
      expect(world.calls.length).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
      expect(world.rows(RECORDS)).toHaveLength(1);
      expect(world.channelIds(GUILD)).not.toContain('cat-a');
      expect(world.channelIds(GUILD)).toContain('cat-b');

      await runCron(EVERY_MINUTE_CRON);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([]);
    },
  );

  it(
    'Bot をすぐに呼び出せなかった依頼も、1分たつと消す。すぐに始めた処理が動いているかもしれない間は触らない',
    {
      meta: { criteria: ['sessions.channel-delete.rule.starts-without-call'] },
    },
    async () => {
      const world = install({});
      at(new Date(NOW.getTime() + 59 * 1000));
      await runCron(EVERY_MINUTE_CRON);
      expect(world.channelIds(GUILD)).toHaveLength(3);

      at(new Date(NOW.getTime() + 60 * 1000));
      await runCron(EVERY_MINUTE_CRON);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([]);
    },
  );

  it('依頼もプッシュ通知も無ければ、DB を1回ずつ読むだけで終わる', async () => {
    at(NOW);
    const world = install({
      records: [recordRow({ deletion_requested_at: null })],
    });
    await runCron(EVERY_MINUTE_CRON);
    expect(world.calls.map(({ path }) => path)).toEqual([
      'rpc/count_pending_push_deliveries',
      RECORDS,
    ]);
  });

  it(
    '削除中のチャンネルには、定期の同期が名前も権限も変えない',
    { meta: { criteria: ['sessions.channel-delete.rule.no-sync'] } },
    async () => {
      at(NOW);
      const changes = async (deletionRequestedAt: string | null) => {
        const world = install({
          records: [recordRow({ deletion_requested_at: deletionRequestedAt })],
        });
        await runCron(CHANNEL_MAINTENANCE_CRON);
        return world.calls.filter(
          ({ service, path }) =>
            service === 'discord' && path.startsWith('/channels/'),
        );
      };
      // 頼まれていなければ、変わったセッションの名前がカテゴリに反映される
      expect(await changes(null)).not.toEqual([]);
      expect(await changes(NOW.toISOString())).toEqual([]);
    },
  );
});

describe('頼まれた削除: あきらめる', () => {
  const FAILED = { deletion_requested_at: null };

  it('権限が足りなければ、消せるものは消し、依頼を取り下げて残りを記録する', async () => {
    at(NOW);
    const world = install({});
    world.intercept(failDeletionOf(['ch1'], 403));
    await requestFromApp();
    expect(world.channelIds(GUILD)).toEqual(['cat', 'ch1']);
    expect(world.rows(RECORDS)).toEqual([
      expect.objectContaining({
        ...FAILED,
        channels: [storedChannel('ch1')],
        deletion_failed_at: NOW.toISOString(),
      }),
    ]);
  });

  it(
    '消せなかったチャンネルと理由を、ログに残す',
    { meta: { commonEvidence: ['bot-requested-deletion-failure'] } },
    async () => {
      at(NOW);
      log.mockClear();
      const world = install({});
      world.intercept(failDeletionOf(['ch1'], 403));
      await requestFromApp();
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringMatching(new RegExp(`${SESSION} ch1 .*403`)),
      );
    },
  );

  it('権限が足りないチャンネルがあっても、まだ試していない分があれば続ける', async () => {
    at(NOW);
    const world = install({});
    world.intercept(({ method, path }) =>
      method !== 'DELETE'
        ? null
        : Response.json({}, { status: path === '/channels/ch1' ? 403 : 429 }),
    );
    const ids = names(3);
    Object.assign(world.rows(RECORDS)[0] ?? {}, {
      channels: ids.map((id) => storedChannel(id)),
    });
    await requestFromApp();
    expect(world.rows(RECORDS)).toEqual([
      expect.objectContaining({
        deletion_requested_at: NOW.toISOString(),
        deletion_failed_at: null,
      }),
    ]);
  });

  it('権限のほかの失敗は、頼まれてから10分であきらめる', async () => {
    const run = async (minutes: number) => {
      at(NOW);
      const world = install({
        records: [recordRow({ deletion_requested_at: minutesBefore(minutes) })],
      });
      world.intercept(failDeletionOf(['cat'], 500));
      await runCron(EVERY_MINUTE_CRON);
      return world.rows(RECORDS)[0];
    };
    expect(await run(9)).toMatchObject({ deletion_failed_at: null });
    expect(await run(10)).toMatchObject({
      ...FAILED,
      channels: [],
      deletion_failed_at: NOW.toISOString(),
    });
  });

  it('予算が足りずに試していないだけなら、10分たっていても次の回に続ける', async () => {
    at(NOW);
    const ids = names(50);
    const world = install({
      records: [
        recordRow({
          channels: ids.map((id) => storedChannel(id)),
          deletion_requested_at: minutesBefore(11),
        }),
      ],
      channels: [channel('cat', null), ...ids.map((id) => channel(id, 'cat'))],
    });
    await runCron(EVERY_MINUTE_CRON);
    expect(world.rows(RECORDS)).toEqual([
      expect.objectContaining({
        deletion_requested_at: minutesBefore(11),
        deletion_failed_at: null,
      }),
    ]);
    await runCron(EVERY_MINUTE_CRON);
    expect(world.rows(RECORDS)).toEqual([]);
  });

  it('記録の形が読めなければ、何も消さずに依頼を取り下げる', async () => {
    at(NOW);
    const world = install({ records: [recordRow({ channels: '壊れた値' })] });
    await requestFromApp();
    expect(world.channelIds(GUILD)).toHaveLength(3);
    expect(world.rows(RECORDS)).toEqual([
      expect.objectContaining({
        ...FAILED,
        channels: '壊れた値',
        deletion_failed_at: NOW.toISOString(),
      }),
    ]);
  });
});
