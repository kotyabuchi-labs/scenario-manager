import {
  type APIInteraction,
  ApplicationCommandOptionType,
  ApplicationCommandType,
  InteractionType,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  env,
  installFakeBotWorld,
  type Row,
  SUBREQUEST_LIMIT,
} from '../../__tests__/fakeBotWorld';
import { slotsOf, storedChannel } from '../../channels/__tests__/storedChannel';
import { routeInteraction } from '../../interactions';
import { LARGEST_TEMPLATE } from './largestTemplate';

import { waitUntil } from 'cloudflare:workers';

vi.mock('cloudflare:workers', () => ({ waitUntil: vi.fn() }));
// 絞り込みの条件まで確かめるため、本物のクライアントを使う。通信は偽の世界がすべて受ける
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

const RECORDS = 'session_discord_channels';
const SESSION = '01J00000000000000000000001';
const GM = '01J00000000000000000000002';
const TEMPLATE = '01J00000000000000000000003';
const GUILD = '100000000000000001';
const OLD_GUILD = '100000000000000002';
const GM_DISCORD = '300000000000000099';
const PLAYERS = Array.from({ length: 12 }, (_, index) => ({
  user_id: `01J000000000000000000001${String(index).padStart(2, '0')}`,
  discord_account_id: `3000000000000000${String(index).padStart(2, '0')}`,
}));

const IN_USE_REPLY = `このセッションのチャンネルは作成済みです。作り直すときは、先に /channels-delete かセッション詳細で削除してください。\nhttps://app.example.test/sessions/${SESSION}`;

/** 25個のチャンネルを作り終えている記録 */
const OLD_CHANNELS = Array.from({ length: 25 }, (_, index) => `old${index}`);
const createdRecord = (overrides: Row = {}): Row => ({
  session_id: SESSION,
  guild_id: GUILD,
  category_id: 'old-cat',
  category_name: '卓A',
  channels: OLD_CHANNELS.map((id) => storedChannel(id)),
  synced_members: { keepers: [GM_DISCORD], slots: slotsOf({}) },
  is_ready: true,
  template_id: 'standard',
  template_name: '標準',
  delete_after: '2026-12-08T00:00:00Z',
  last_synced_at: '2026-12-08T00:00:00Z',
  created_at: '2026-12-01T00:00:00Z',
  deletion_requested_at: null,
  deletion_failed_at: '2026-12-08T00:00:00Z',
  ...overrides,
});

const toChannels = (ids: string[]) =>
  ids.map((id) => ({ id, name: id, parent_id: null }));

const install = (
  remaining: string[],
  record: Row = createdRecord(),
  /** 前に作ったサーバーに残っているチャンネル。無ければ、Bot はそのサーバーにいない */
  remainingInOldGuild?: string[],
) =>
  installFakeBotWorld({
    tables: {
      [RECORDS]: [record],
      game_sessions: [
        {
          game_session_id: SESSION,
          session_name: '卓A',
          session_phase: 'RECRUITING',
          schedule_phase: 'ADJUSTING',
          manager_ids: [GM],
          created_by_id: GM,
          max_participant_count: 8,
          remaining_seat_count: 0,
          game_schedule_time_blocks: [],
          session_channel_templates: null,
        },
      ],
      session_participants: PLAYERS.map(({ user_id }, index) => ({
        session_id: SESSION,
        user_id,
        participant_status: 'CONFIRMED',
        participant_type: index < 8 ? 'PLAYER' : 'SPECTATOR',
        approved_at: '2026-12-01T00:00:00Z',
        created_at: '2026-12-01T00:00:00Z',
        session_player_slots: null,
      })),
      users: [
        {
          user_id: GM,
          discord_account_id: GM_DISCORD,
          discord_channel_templates: [
            { name: '自分の構成', channels: LARGEST_TEMPLATE },
          ],
        },
        ...PLAYERS,
      ],
    },
    guilds: {
      [GUILD]: toChannels(remaining),
      ...(isNil(remainingInOldGuild)
        ? {}
        : { [OLD_GUILD]: toChannels(remainingInOldGuild) }),
    },
  });

const runChannels = async () => {
  await routeInteraction(
    {
      type: InteractionType.ApplicationCommand,
      token: 'token-1',
      guild_id: GUILD,
      member: { user: { id: GM_DISCORD }, permissions: '16' },
      data: {
        name: 'channels',
        type: ApplicationCommandType.ChatInput,
        options: [
          { name: 'session', value: SESSION },
          { name: 'template', value: TEMPLATE },
        ].map((option) => ({
          ...option,
          type: ApplicationCommandOptionType.String,
        })),
      },
    } as unknown as APIInteraction,
    env,
  );
  await vi.mocked(waitUntil).mock.lastCall?.[0];
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/channels での作り直し', () => {
  it(
    '手ですべて消したあとなら、25個でも外部への呼び出しの上限に収めて作り直し、前の状態を残さない',
    {
      meta: {
        criteria: [
          'sessions.channel-delete.recreate.after-manual',
          'sessions.channel-delete.limit.requests#recreate',
        ],
      },
    },
    async () => {
      const world = install(['unrelated']);
      await runChannels();
      // 無関係のチャンネルと、カテゴリと25個のチャンネル
      expect(world.channelIds(GUILD)).toHaveLength(27);
      expect(world.replies).toEqual([
        { content: expect.stringContaining('チャンネルを作成しました') },
      ]);
      expect(world.rows(RECORDS)).toEqual([
        expect.objectContaining({
          is_ready: true,
          category_id: world.channelIds(GUILD)[1],
          template_name: '自分の構成',
          delete_after: null,
          deletion_failed_at: null,
        }),
      ]);
      expect(world.calls.length).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
    },
  );

  it('前に作ったサーバーから Bot が外されていれば、残っていないものとして作り直す', async () => {
    const world = install([], createdRecord({ guild_id: OLD_GUILD }));
    await runChannels();
    expect(world.channelIds(GUILD)).toHaveLength(26);
    expect(world.rows(RECORDS)).toEqual([
      expect.objectContaining({ guild_id: GUILD }),
    ]);
  });

  it('別のサーバーに残っていれば、そのサーバーでなくても消せるセッション詳細だけを案内する', async () => {
    const world = install([], createdRecord({ guild_id: OLD_GUILD }), [
      'old24',
    ]);
    await runChannels();
    expect(world.channelIds(GUILD)).toEqual([]);
    expect(world.replies).toEqual([
      {
        content: `このセッションのチャンネルは、別のサーバーに作成済みです。作り直すときは、先にセッション詳細で削除してください。\nhttps://app.example.test/sessions/${SESSION}`,
      },
    ]);
  });

  it(
    'チャンネルかカテゴリが1つでも残っていれば作らず、先に削除することを促してリンクを返す',
    { meta: { criteria: ['sessions.channel-delete.recreate.remaining'] } },
    async () => {
      for (const remaining of ['old24', 'old-cat']) {
        const world = install([remaining]);
        await runChannels();
        expect(world.channelIds(GUILD)).toEqual([remaining]);
        expect(world.rows(RECORDS)).toEqual([createdRecord()]);
        expect(world.replies).toEqual([{ content: IN_USE_REPLY }]);
      }
    },
  );

  it(
    '削除中なら作らず、終わってからもう一度実行することを促す',
    { meta: { criteria: ['sessions.channel-delete.recreate.deleting'] } },
    async () => {
      const deleting = {
        deletion_requested_at: '2026-12-08T00:00:00Z',
        deletion_failed_at: null,
      };
      // すべて消えていても、記録が片付くまでは作らない
      const world = install([], createdRecord(deleting));
      await runChannels();
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([createdRecord(deleting)]);
      expect(world.replies).toEqual([
        {
          content:
            'チャンネルを削除しています。終わってから、もう一度実行してください。',
        },
      ]);
    },
  );

  it('残りを確かめられなければ作らず、作成できなかったことを知らせる', async () => {
    for (const status of [403, 500]) {
      const world = install([]);
      world.intercept(({ method, path }) =>
        method === 'GET' && path === `/guilds/${GUILD}/channels`
          ? Response.json({}, { status })
          : null,
      );
      await runChannels();
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([createdRecord()]);
      expect(world.replies).toEqual([
        {
          content: expect.stringContaining('チャンネルを作成できませんでした'),
        },
      ]);
    }
  });

  it('確かめる間に削除を頼まれたか作り直されたら、取り直さない', async () => {
    for (const change of [
      { deletion_requested_at: '2026-12-09T00:00:00Z' },
      { category_id: 'new-cat' },
    ]) {
      const world = install([]);
      world.intercept(({ method, path }) => {
        if (method === 'GET' && path === `/guilds/${GUILD}/channels`) {
          Object.assign(world.rows(RECORDS)[0] ?? {}, change);
        }
        return null;
      });
      await runChannels();
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([createdRecord(change)]);
    }
  });
});
