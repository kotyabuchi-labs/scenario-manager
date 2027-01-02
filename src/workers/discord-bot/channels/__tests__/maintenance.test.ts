import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DiscordApiError,
  deleteChannel,
  fetchUserVoiceChannelId,
  grantMemberPermission,
  listGuildChannels,
  renameChannel,
  revokeMemberPermission,
  sendChannelMessage,
} from '../../discordApi';
import { CHANNEL_MAINTENANCE_CRON, EVERY_MINUTE_CRON } from '../../schedules';
import { memberOverwrite } from '../access';
import { MAX_SUBREQUESTS } from '../budget';
import { DELETE_GRACE_MS } from '../deletion';
import { runChannelMaintenance } from '../maintenance';
import {
  deleteReadyRecord,
  deleteStaleCreation,
  fetchChannelSessions,
  fetchConfirmedMembersOf,
  fetchReadyRecords,
  fetchScheduleStartsOf,
  fetchStaleCreations,
  touchRecords,
  updateRecord,
} from '../maintenanceRepository';
import { fetchDiscordIds } from '../repository';
import { parseChannelState } from '../schema';
import { grantsOf, slotsOf, storedChannel } from './storedChannel';

import { readFileSync } from 'node:fs';
import { err, ok } from '@/types/result';

import type { DiscordBotEnv } from '../../env';
import type {
  ChannelRecordRow,
  ChannelSessionRow,
  SessionParticipantRow,
  StoredChannel,
} from '../types';

vi.mock('../maintenanceRepository', () => ({
  deleteReadyRecord: vi.fn(),
  deleteStaleCreation: vi.fn(),
  fetchChannelSessions: vi.fn(),
  fetchConfirmedMembersOf: vi.fn(),
  fetchReadyRecords: vi.fn(),
  fetchScheduleStartsOf: vi.fn(),
  fetchStaleCreations: vi.fn(),
  touchRecords: vi.fn(),
  updateRecord: vi.fn(),
}));
vi.mock('../repository', () => ({ fetchDiscordIds: vi.fn() }));
vi.mock('../../discordApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../discordApi')>()),
  deleteChannel: vi.fn(),
  fetchUserVoiceChannelId: vi.fn(),
  grantMemberPermission: vi.fn(),
  listGuildChannels: vi.fn(),
  renameChannel: vi.fn(),
  revokeMemberPermission: vi.fn(),
  sendChannelMessage: vi.fn(),
}));

const env = {} as DiscordBotEnv;
const now = new Date('2026-12-09T03:00:00Z');
/** 日本時間 4:30（削除してよい時間帯） */
const early = new Date('2026-12-08T19:30:00Z');
const SESSION = '01J00000000000000000000001';
const GM = '01J00000000000000000000002';
const PL = '01J00000000000000000000003';
const GUILD = '100000000000000001';
const GM_DISCORD = '300000000000000001';
const PL_DISCORD = '300000000000000002';

const CHANNELS: StoredChannel[] = [
  storedChannel('general', { granted: grantsOf({ [GM_DISCORD]: 'write' }) }),
  storedChannel('pc1', {
    target: 'slots',
    slot: 1,
    slots: [1],
    granted: grantsOf({ [GM_DISCORD]: 'write' }),
  }),
];

const record = (
  overrides: Partial<ChannelRecordRow> = {},
): ChannelRecordRow => ({
  session_id: SESSION,
  guild_id: GUILD,
  category_id: 'cat',
  category_name: '[日程調整中]卓A',
  channels: CHANNELS,
  synced_members: { keepers: [GM_DISCORD], slots: slotsOf({}) },
  delete_after: null,
  created_at: '2026-12-01T00:00:00Z',
  deletion_requested_at: null,
  ...overrides,
});

const session = (
  overrides: Partial<ChannelSessionRow> = {},
): ChannelSessionRow => ({
  game_session_id: SESSION,
  session_name: '卓A',
  session_phase: 'RECRUITING',
  schedule_phase: 'ADJUSTING',
  manager_ids: [GM],
  created_by_id: GM,
  max_participant_count: 1,
  remaining_seat_count: 1,
  ...overrides,
});

const confirmedPlayer: SessionParticipantRow = {
  session_id: SESSION,
  user_id: PL,
  participant_type: 'PLAYER',
  approved_at: '2026-12-02T00:00:00Z',
  created_at: '2026-12-01T00:00:00Z',
  session_player_slots: null,
};

/** サーバーに残っているチャンネル */
const listed = (ids: string[]) =>
  ids.map((id) => ({ id, name: id, parentId: null, lastMessageId: null }));

const notFound = (code: number) =>
  new DiscordApiError(404, JSON.stringify({ code, message: 'Unknown' }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchReadyRecords).mockResolvedValue(ok([record()]));
  vi.mocked(fetchStaleCreations).mockResolvedValue(ok([]));
  vi.mocked(fetchChannelSessions).mockResolvedValue(ok([session()]));
  vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([]));
  vi.mocked(fetchScheduleStartsOf).mockResolvedValue(ok(new Map()));
  vi.mocked(fetchDiscordIds).mockResolvedValue(
    ok([
      { user_id: GM, discord_account_id: GM_DISCORD, nickname: 'GM' },
      { user_id: PL, discord_account_id: PL_DISCORD, nickname: 'PL' },
    ]),
  );
  vi.mocked(updateRecord).mockResolvedValue(ok(undefined));
  vi.mocked(touchRecords).mockResolvedValue(ok(undefined));
  vi.mocked(deleteReadyRecord).mockResolvedValue(ok(undefined));
  vi.mocked(deleteStaleCreation).mockResolvedValue(ok(undefined));
  vi.mocked(grantMemberPermission).mockResolvedValue(ok(undefined));
  vi.mocked(revokeMemberPermission).mockResolvedValue(ok(undefined));
  vi.mocked(renameChannel).mockResolvedValue(ok(undefined));
  vi.mocked(deleteChannel).mockResolvedValue(ok(undefined));
  vi.mocked(sendChannelMessage).mockResolvedValue(ok(undefined));
  vi.mocked(listGuildChannels).mockResolvedValue(ok([]));
  vi.mocked(fetchUserVoiceChannelId).mockResolvedValue(ok(null));
});

describe('runChannelMaintenance: 同期', () => {
  it('変化が無ければ Discord を呼ばず、同期時刻だけ進める', async () => {
    const summary = await runChannelMaintenance(env, now);
    expect(grantMemberPermission).not.toHaveBeenCalled();
    expect(updateRecord).not.toHaveBeenCalled();
    expect(touchRecords).toHaveBeenCalledWith(env, [SESSION], now);
    expect(summary.synced).toBe(0);
  });

  it('参加確定した PL に権限を付け、PC チャンネルの割り当てと付与済みの人を記録する', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    const summary = await runChannelMaintenance(env, now);
    expect(grantMemberPermission).toHaveBeenCalledWith(
      env,
      'general',
      PL_DISCORD,
      memberOverwrite('text', 'write'),
    );
    expect(grantMemberPermission).toHaveBeenCalledWith(
      env,
      'pc1',
      PL_DISCORD,
      memberOverwrite('text', 'write'),
    );
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({
        state: {
          channels: CHANNELS.map((channel) => ({
            ...channel,
            granted: grantsOf({ [GM_DISCORD]: 'write', [PL_DISCORD]: 'write' }),
          })),
          synced: { keepers: [GM_DISCORD], slots: slotsOf({ 1: PL }) },
        },
        deleteAfter: null,
      }),
      now,
    );
    expect(touchRecords).not.toHaveBeenCalled();
    expect(summary.synced).toBe(1);
  });

  it('日程が確定したらカテゴリ名を変える', async () => {
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ schedule_phase: 'CONFIRMED' })]),
    );
    vi.mocked(fetchScheduleStartsOf).mockResolvedValue(
      ok(new Map([[SESSION, [new Date('2026-12-19T11:00:00Z')]]])),
    );
    await runChannelMaintenance(env, now);
    expect(renameChannel).toHaveBeenCalledWith(env, 'cat', '[12/19]卓A');
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({ categoryName: '[12/19]卓A' }),
      now,
    );
  });

  it('サーバーにいない PL は記録から外し、次回付け直す', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    vi.mocked(grantMemberPermission).mockResolvedValue(err(notFound(10013)));
    await runChannelMaintenance(env, now);
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({
        state: {
          channels: CHANNELS,
          synced: { keepers: [GM_DISCORD], slots: slotsOf({ 1: PL }) },
        },
      }),
      now,
    );
  });

  it('サーバーにいない人への付与は1回で打ち切り、ほかの人には付ける', async () => {
    const spectator = '01J00000000000000000000006';
    const spectatorDiscord = '300000000000000003';
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(
      ok([
        confirmedPlayer,
        {
          ...confirmedPlayer,
          user_id: spectator,
          participant_type: 'SPECTATOR',
        },
      ]),
    );
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([
        record({
          channels: CHANNELS.map((channel) =>
            channel.channel_id === 'general'
              ? { ...channel, spectator_access: 'write' as const }
              : channel,
          ),
        }),
      ]),
    );
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        { user_id: GM, discord_account_id: GM_DISCORD, nickname: 'GM' },
        { user_id: PL, discord_account_id: PL_DISCORD, nickname: 'PL' },
        {
          user_id: spectator,
          discord_account_id: spectatorDiscord,
          nickname: 'spectator',
        },
      ]),
    );
    vi.mocked(grantMemberPermission).mockImplementation(
      async (_env, _channelId, discordUserId) =>
        discordUserId === PL_DISCORD ? err(notFound(10013)) : ok(undefined),
    );
    await runChannelMaintenance(env, now);
    expect(
      vi
        .mocked(grantMemberPermission)
        .mock.calls.map(([, channelId, userId]) => [channelId, userId]),
    ).toEqual([
      ['general', PL_DISCORD],
      ['general', spectatorDiscord],
    ]);
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({
        state: expect.objectContaining({
          channels: [
            expect.objectContaining({
              granted: grantsOf({
                [GM_DISCORD]: 'write',
                [spectatorDiscord]: 'write',
              }),
            }),
            CHANNELS[1],
          ],
        }),
      }),
      now,
    );
  });

  it('手動で消されたチャンネルがあっても、同じ人への残りの付与は続ける', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    vi.mocked(grantMemberPermission).mockImplementation(
      async (_env, channelId) =>
        channelId === 'general' ? err(notFound(10003)) : ok(undefined),
    );
    await runChannelMaintenance(env, now);
    expect(grantMemberPermission).toHaveBeenCalledWith(
      env,
      'pc1',
      PL_DISCORD,
      memberOverwrite('text', 'write'),
    );
  });

  it('手動で消されたチャンネルへの操作は成功扱いにする', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    vi.mocked(grantMemberPermission).mockResolvedValue(err(notFound(10003)));
    await runChannelMaintenance(env, now);
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({
        state: expect.objectContaining({
          channels: CHANNELS.map((channel) =>
            expect.objectContaining({
              channel_id: channel.channel_id,
              granted: grantsOf({
                [GM_DISCORD]: 'write',
                [PL_DISCORD]: 'write',
              }),
            }),
          ),
        }),
      }),
      now,
    );
  });

  it('カテゴリ名の変更に失敗しても権限は記録し、名前は次回やり直す', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ schedule_phase: 'CONFIRMED' })]),
    );
    vi.mocked(fetchScheduleStartsOf).mockResolvedValue(
      ok(new Map([[SESSION, [new Date('2026-12-19T11:00:00Z')]]])),
    );
    vi.mocked(renameChannel).mockResolvedValue(
      err(new DiscordApiError(429, '{}')),
    );
    const summary = await runChannelMaintenance(env, now);
    const patch = vi.mocked(updateRecord).mock.calls[0]?.[2];
    expect(patch?.state?.channels[0]?.granted).toEqual(
      grantsOf({ [GM_DISCORD]: 'write', [PL_DISCORD]: 'write' }),
    );
    expect(patch).not.toHaveProperty('categoryName');
    expect(summary.synced).toBe(1);
  });

  it('終了後に再開されたら削除予定の取り消しを告知する', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record({ delete_after: '2026-12-10T00:00:00Z' })]),
    );
    await runChannelMaintenance(env, now);
    expect(sendChannelMessage).toHaveBeenCalledWith(
      env,
      'general',
      expect.objectContaining({
        content: expect.stringContaining('取り消しました'),
      }),
    );
  });

  it('途中で失敗したら、済んだところまでを記録して次回に続きを行う', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    vi.mocked(grantMemberPermission).mockImplementation(
      async (_env, channelId) =>
        channelId === 'pc1'
          ? err(new DiscordApiError(403, '{"code":50013}'))
          : ok(undefined),
    );
    const summary = await runChannelMaintenance(env, now);
    const saved = vi.mocked(updateRecord).mock.calls[0]?.[2].state?.channels;
    expect(
      saved?.map((channel) =>
        channel.granted.map((grant) => grant.discord_user_id),
      ),
    ).toEqual([[GM_DISCORD, PL_DISCORD], [GM_DISCORD]]);
    expect(touchRecords).toHaveBeenCalledWith(env, [SESSION], now);
    expect(summary.failed).toBe(1);
  });

  it('外せない権限が残ったら、次の人に秘匿を見せない', async () => {
    const next = '01J00000000000000000000006';
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([
        record({
          channels: CHANNELS.map((channel) => ({
            ...channel,
            granted: grantsOf({ [GM_DISCORD]: 'write', [PL_DISCORD]: 'write' }),
          })),
          synced_members: { keepers: [GM_DISCORD], slots: slotsOf({ 1: PL }) },
        }),
      ]),
    );
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(
      ok([{ ...confirmedPlayer, user_id: next }]),
    );
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        { user_id: GM, discord_account_id: GM_DISCORD, nickname: 'GM' },
        { user_id: next, discord_account_id: 'next', nickname: 'next' },
      ]),
    );
    vi.mocked(revokeMemberPermission).mockResolvedValue(
      err(new DiscordApiError(403, '{"code":50013}')),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(revokeMemberPermission).toHaveBeenCalledTimes(2);
    expect(grantMemberPermission).not.toHaveBeenCalled();
    expect(summary.failed).toBe(1);
  });

  it('レート制限に当たったら残りの記録を処理しない', async () => {
    const second = '01J00000000000000000000005';
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record(), record({ session_id: second })]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session(), session({ game_session_id: second })]),
    );
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(
      ok([confirmedPlayer, { ...confirmedPlayer, session_id: second }]),
    );
    vi.mocked(grantMemberPermission).mockResolvedValue(
      err(new DiscordApiError(429, '{}')),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(grantMemberPermission).toHaveBeenCalledTimes(1);
    expect(summary.failed).toBe(1);
    expect(summary.deferred).toBe(1);
  });

  it('材料の取得に失敗したら何もしない', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(err(new Error('db')));
    const summary = await runChannelMaintenance(env, now);
    expect(grantMemberPermission).not.toHaveBeenCalled();
    expect(touchRecords).not.toHaveBeenCalled();
    expect(summary.synced).toBe(0);
  });
});

describe('runChannelMaintenance: 終了後の削除', () => {
  it('終了したら削除予定を告知し、7日後を記録する', async () => {
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(sendChannelMessage).toHaveBeenCalledWith(
      env,
      'general',
      expect.objectContaining({
        content: expect.stringContaining('終了しました'),
      }),
    );
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      { deleteAfter: new Date(now.getTime() + DELETE_GRACE_MS) },
      now,
    );
    expect(deleteChannel).not.toHaveBeenCalled();
    expect(summary.deletionScheduled).toBe(1);
  });

  it('削除予定の告知に失敗したら削除予定を入れず、失敗として次回に回す', async () => {
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(sendChannelMessage).mockResolvedValue(
      err(new DiscordApiError(500, '{}')),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(sendChannelMessage).toHaveBeenCalledTimes(1);
    expect(updateRecord).not.toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({ deleteAfter: expect.any(Date) }),
      expect.anything(),
    );
    expect(summary.deletionScheduled).toBe(0);
    expect(summary.failed).toBe(1);
    expect(touchRecords).toHaveBeenCalledWith(env, [SESSION], now);
  });

  it('告知の再試行で投稿できたら、その時点から7日後を記録する', async () => {
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(sendChannelMessage).mockResolvedValueOnce(
      err(new DiscordApiError(500, '{}')),
    );
    await runChannelMaintenance(env, now);
    const retriedAt = new Date(now.getTime() + 10 * 60 * 1000);
    const summary = await runChannelMaintenance(env, retriedAt);
    expect(sendChannelMessage).toHaveBeenCalledTimes(2);
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      { deleteAfter: new Date(retriedAt.getTime() + DELETE_GRACE_MS) },
      retriedAt,
    );
    expect(summary.deletionScheduled).toBe(1);
  });

  it('削除の予告は、PL 全員が見られるテキストチャンネルを優先して書く', async () => {
    const pc = storedChannel('pc1', { target: 'slots', slots: [1] });
    const keeperOnly = storedChannel('gm', { player_access: 'hidden' });
    const cases = [
      { channels: [keeperOnly, storedChannel('general')], target: 'general' },
      { channels: [pc, storedChannel('general')], target: 'general' },
      { channels: [pc], target: 'pc1' },
    ];
    for (const { channels, target } of cases) {
      vi.mocked(sendChannelMessage).mockClear();
      vi.mocked(fetchReadyRecords).mockResolvedValue(
        ok([record({ channels })]),
      );
      vi.mocked(fetchChannelSessions).mockResolvedValue(
        ok([session({ session_phase: 'COMPLETED' })]),
      );
      await runChannelMaintenance(env, now);
      expect(
        vi.mocked(sendChannelMessage).mock.calls.map((call) => call[1]),
      ).toEqual([target]);
    }
  });

  it('予告先のテキストチャンネルが無ければ削除予定を入れない', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([
        record({
          channels: [storedChannel('voice', { kind: 'voice' })],
        }),
      ]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'CANCELLED' })]),
    );
    vi.mocked(listGuildChannels).mockResolvedValue(ok(listed(['voice'])));
    const summary = await runChannelMaintenance(env, now);
    expect(sendChannelMessage).not.toHaveBeenCalled();
    expect(updateRecord).not.toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({ deleteAfter: expect.any(Date) }),
      expect.anything(),
    );
    expect(summary.deletionScheduled).toBe(0);
    expect(touchRecords).toHaveBeenCalledWith(env, [SESSION], now);
  });

  it(
    '手ですべて消したあとに終了・中止すると、記録を消して作成済みの扱いをやめる',
    {
      meta: { criteria: ['sessions.channel-delete.rule.closed-after-manual'] },
    },
    async () => {
      const voiceOnly = [storedChannel('voice', { kind: 'voice' })];
      for (const [phase, channels] of [
        ['COMPLETED', CHANNELS],
        ['CANCELLED', CHANNELS],
        // お知らせを書くテキストチャンネルが無い構成
        ['COMPLETED', voiceOnly],
      ] as const) {
        vi.mocked(deleteReadyRecord).mockClear();
        vi.mocked(fetchReadyRecords).mockResolvedValue(
          ok([record({ channels: [...channels] })]),
        );
        vi.mocked(fetchChannelSessions).mockResolvedValue(
          ok([session({ session_phase: phase })]),
        );
        vi.mocked(sendChannelMessage).mockResolvedValue(err(notFound(10003)));
        vi.mocked(listGuildChannels).mockResolvedValue(
          ok(listed(['unrelated'])),
        );
        const summary = await runChannelMaintenance(env, now);
        expect(deleteReadyRecord).toHaveBeenCalledOnce();
        expect(summary.deleted).toBe(1);
      }
    },
  );

  it('お知らせを書くチャンネルだけが消されていれば、記録から外し、次の回に残りのチャンネルへ書く', async () => {
    let saved = record();
    vi.mocked(fetchReadyRecords).mockImplementation(async () => ok([saved]));
    vi.mocked(updateRecord).mockImplementation(async (_env, _id, patch) => {
      if (patch.state !== undefined) {
        saved = { ...saved, channels: patch.state.channels };
      }
      return ok(undefined);
    });
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(sendChannelMessage).mockImplementation(async (_env, id) =>
      id === 'general' ? err(notFound(10003)) : ok(undefined),
    );
    vi.mocked(listGuildChannels).mockResolvedValue(ok(listed(['cat', 'pc1'])));
    await runChannelMaintenance(env, now);
    expect(deleteReadyRecord).not.toHaveBeenCalled();
    expect(saved.channels).toEqual([CHANNELS[1]]);

    const summary = await runChannelMaintenance(env, now);
    expect(sendChannelMessage).toHaveBeenLastCalledWith(
      env,
      'pc1',
      expect.anything(),
    );
    expect(summary.deletionScheduled).toBe(1);
  });

  it('残っているかを確かめられなければ、記録を消さない', async () => {
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(sendChannelMessage).mockResolvedValue(err(notFound(10003)));
    vi.mocked(listGuildChannels).mockResolvedValue(
      err(new DiscordApiError(500, '')),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(deleteReadyRecord).not.toHaveBeenCalled();
    expect(summary.failed).toBe(1);
  });

  it('削除予定を過ぎたら子チャンネル → カテゴリの順に消して記録も消す', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record({ delete_after: '2026-12-08T00:00:00Z' })]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'CANCELLED' })]),
    );
    const summary = await runChannelMaintenance(env, early);
    expect(vi.mocked(deleteChannel).mock.calls.map((c) => c[1])).toEqual([
      'general',
      'pc1',
      'cat',
    ]);
    expect(deleteReadyRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION, category_id: 'cat' }),
    );
    expect(summary.deleted).toBe(1);
  });

  it('子チャンネルが消せなければカテゴリは残し、残りだけを記録する', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record({ delete_after: '2026-12-08T00:00:00Z' })]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(deleteChannel).mockImplementation(async (_env, id) =>
      id === 'pc1' ? err(new DiscordApiError(500, '')) : ok(undefined),
    );
    await runChannelMaintenance(env, early);
    expect(vi.mocked(deleteChannel).mock.calls.map((c) => c[1])).toEqual([
      'general',
      'pc1',
    ]);
    expect(deleteReadyRecord).not.toHaveBeenCalled();
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      {
        state: {
          channels: [CHANNELS[1]],
          synced: { keepers: [GM_DISCORD], slots: slotsOf({}) },
        },
      },
      early,
    );
  });

  it('早朝以外の時間帯は削除しない', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record({ delete_after: '2026-12-08T00:00:00Z' })]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    await runChannelMaintenance(env, now);
    expect(listGuildChannels).not.toHaveBeenCalled();
    expect(deleteChannel).not.toHaveBeenCalled();
  });

  it('直近1時間に投稿があれば削除を延ばす', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record({ delete_after: '2026-12-08T00:00:00Z' })]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    // 10分前に作られた Snowflake
    const recentId = (
      (BigInt(early.getTime() - 10 * 60 * 1000) - BigInt(1420070400000)) <<
      BigInt(22)
    ).toString();
    vi.mocked(listGuildChannels).mockResolvedValue(
      ok([{ id: 'pc1', name: '', parentId: 'cat', lastMessageId: recentId }]),
    );
    await runChannelMaintenance(env, early);
    expect(deleteChannel).not.toHaveBeenCalled();
    expect(deleteReadyRecord).not.toHaveBeenCalled();
  });

  it('このカテゴリのボイスチャンネルに人がいれば削除を延ばす', async () => {
    const voice = storedChannel('vc', {
      kind: 'voice',
      spectator_access: 'write',
      granted: grantsOf({ [GM_DISCORD]: 'write' }),
    });
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([
        record({
          delete_after: '2026-12-08T00:00:00Z',
          channels: [...CHANNELS, voice],
        }),
      ]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(fetchUserVoiceChannelId).mockResolvedValue(ok('vc'));
    await runChannelMaintenance(env, early);
    expect(fetchUserVoiceChannelId).toHaveBeenCalledWith(
      env,
      GUILD,
      GM_DISCORD,
    );
    expect(deleteChannel).not.toHaveBeenCalled();
  });

  it('別のボイスチャンネルにいるだけなら削除する', async () => {
    const voice = storedChannel('vc', {
      kind: 'voice',
      spectator_access: 'write',
      granted: grantsOf({ [GM_DISCORD]: 'write' }),
    });
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([
        record({
          delete_after: '2026-12-08T00:00:00Z',
          channels: [...CHANNELS, voice],
        }),
      ]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(fetchUserVoiceChannelId).mockResolvedValue(ok('other-vc'));
    const summary = await runChannelMaintenance(env, early);
    expect(summary.deleted).toBe(1);
  });

  it('削除予定の前なら何もしない', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record({ delete_after: '2026-12-10T00:00:00Z' })]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    await runChannelMaintenance(env, now);
    expect(deleteChannel).not.toHaveBeenCalled();
    expect(sendChannelMessage).not.toHaveBeenCalled();
  });

  it('再開されたセッションは削除予定を取り消す', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([record({ delete_after: '2026-12-10T00:00:00Z' })]),
    );
    await runChannelMaintenance(env, now);
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      expect.objectContaining({ deleteAfter: null }),
      now,
    );
  });
});

describe('runChannelMaintenance: 終了後に退会した人', () => {
  /** PL に全チャンネルの閲覧を付けてある、終わったセッションの記録 */
  const closedRecord = (overrides: Partial<ChannelRecordRow> = {}) =>
    record({
      channels: CHANNELS.map((channel) => ({
        ...channel,
        granted: grantsOf({ [GM_DISCORD]: 'write', [PL_DISCORD]: 'write' }),
      })),
      synced_members: { keepers: [GM_DISCORD], slots: slotsOf({ 1: PL }) },
      delete_after: '2026-12-15T00:00:00Z',
      ...overrides,
    });
  const revokedTargets = () =>
    vi
      .mocked(revokeMemberPermission)
      .mock.calls.map(([, channelId, userId]) => [channelId, userId]);

  beforeEach(() => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(ok([closedRecord()]));
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    // 退会すると、参加の行は残り、Discord の番号が消える
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        { user_id: GM, discord_account_id: GM_DISCORD, nickname: 'GM' },
        { user_id: PL, discord_account_id: null, nickname: '退会した利用者' },
      ]),
    );
  });

  it.each([
    'COMPLETED',
    'CANCELLED',
  ] as const)('%s のセッションでも、退会した人の権限だけを外して記録し、削除予定は変えない', async (session_phase) => {
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase, session_name: '変わった名前' })]),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(revokedTargets()).toEqual([
      ['general', PL_DISCORD],
      ['pc1', PL_DISCORD],
    ]);
    const patch = vi.mocked(updateRecord).mock.calls[0]?.[2];
    expect(patch).toEqual({
      state: {
        channels: CHANNELS,
        synced: { keepers: [GM_DISCORD], slots: slotsOf({ 1: PL }) },
      },
    });
    expect(renameChannel).not.toHaveBeenCalled();
    expect(sendChannelMessage).not.toHaveBeenCalled();
    expect(summary.synced).toBe(1);
  });

  it('GM が退会したら、カテゴリの権限も外す', async () => {
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        { user_id: GM, discord_account_id: null, nickname: '退会した利用者' },
        { user_id: PL, discord_account_id: PL_DISCORD, nickname: 'PL' },
      ]),
    );
    await runChannelMaintenance(env, now);
    expect(revokedTargets()).toEqual([
      ['cat', GM_DISCORD],
      ['general', GM_DISCORD],
      ['pc1', GM_DISCORD],
    ]);
  });

  it('終わったあとは、残っている人の権限を足しも外しもしない', async () => {
    // PL が観戦者に変わった直後に終わったセッション
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(
      ok([{ ...confirmedPlayer, participant_type: 'SPECTATOR' }]),
    );
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        { user_id: GM, discord_account_id: GM_DISCORD, nickname: 'GM' },
        { user_id: PL, discord_account_id: PL_DISCORD, nickname: 'PL' },
      ]),
    );
    await runChannelMaintenance(env, now);
    expect(revokeMemberPermission).not.toHaveBeenCalled();
    expect(grantMemberPermission).not.toHaveBeenCalled();
    expect(updateRecord).not.toHaveBeenCalled();
  });

  it('1つのチャンネルで外せなくても、ほかのチャンネルからは外し、残りを次の回に回す', async () => {
    vi.mocked(revokeMemberPermission).mockImplementation(
      async (_env, channelId) =>
        channelId === 'general'
          ? err(new DiscordApiError(403, '{"code":50013}'))
          : ok(undefined),
    );
    const summary = await runChannelMaintenance(env, now);
    const saved = vi.mocked(updateRecord).mock.calls[0]?.[2].state?.channels;
    expect(
      saved?.map(({ granted }) =>
        granted.map((grant) => grant.discord_user_id),
      ),
    ).toEqual([[GM_DISCORD, PL_DISCORD], [GM_DISCORD]]);
    expect(summary.failed).toBe(1);
  });

  it('外せなくても、削除予定の告知は止めず、次の回に外し直す', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([closedRecord({ delete_after: null })]),
    );
    vi.mocked(revokeMemberPermission).mockResolvedValue(
      err(new DiscordApiError(403, '{"code":50013}')),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(sendChannelMessage).toHaveBeenCalledTimes(1);
    expect(updateRecord).toHaveBeenLastCalledWith(
      env,
      expect.objectContaining({ session_id: SESSION }),
      { deleteAfter: new Date(now.getTime() + DELETE_GRACE_MS) },
      now,
    );
    expect(summary.deletionScheduled).toBe(1);
  });
});

describe('runChannelMaintenance: 作成途中の片付け', () => {
  beforeEach(() => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(ok([]));
  });

  it('残ったカテゴリと子チャンネルを消し、記録も消す', async () => {
    vi.mocked(fetchStaleCreations).mockResolvedValue(ok([record()]));
    vi.mocked(listGuildChannels).mockResolvedValue(
      ok([
        { id: 'cat', name: '', parentId: null, lastMessageId: null },
        { id: 'child', name: '', parentId: 'cat', lastMessageId: null },
        { id: 'other', name: '', parentId: 'elsewhere', lastMessageId: null },
      ]),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(vi.mocked(deleteChannel).mock.calls.map((c) => c[1])).toEqual([
      'child',
      'cat',
    ]);
    expect(deleteStaleCreation).toHaveBeenCalledWith(
      env,
      SESSION,
      expect.any(Date),
    );
    expect(summary.cleaned).toBe(1);
  });

  it('カテゴリ未作成なら記録だけ消す', async () => {
    vi.mocked(fetchStaleCreations).mockResolvedValue(
      ok([record({ category_id: null, category_name: null })]),
    );
    await runChannelMaintenance(env, now);
    expect(listGuildChannels).not.toHaveBeenCalled();
    expect(deleteStaleCreation).toHaveBeenCalled();
  });

  it('作れたか分からないカテゴリは、作成の記録と名前・時刻が合う空のものだけを消す', async () => {
    const name = '[日程調整中]卓A';
    const createdAt = '2026-12-01T00:00:00Z';
    /** 作成日時から Discord の ID を作る */
    const idAt = (iso: string, sequence: number) =>
      String(
        (BigInt(Date.parse(iso) - 1420070400000) << BigInt(22)) +
          BigInt(sequence),
      );
    const lost = idAt('2026-12-01T00:00:05Z', 1);
    const inUse = idAt('2026-12-01T00:00:05Z', 2);
    const older = idAt('2026-11-01T00:00:00Z', 3);
    const renamed = idAt('2026-12-01T00:00:05Z', 4);
    vi.mocked(fetchStaleCreations).mockResolvedValue(
      ok([
        record({
          category_id: null,
          category_name: name,
          created_at: createdAt,
        }),
      ]),
    );
    vi.mocked(listGuildChannels).mockResolvedValue(
      ok([
        { id: inUse, name, parentId: null, lastMessageId: null },
        { id: 'child', name: '一般', parentId: inUse, lastMessageId: null },
        { id: older, name, parentId: null, lastMessageId: null },
        { id: renamed, name: '別の卓', parentId: null, lastMessageId: null },
        { id: lost, name, parentId: null, lastMessageId: null },
      ]),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(vi.mocked(deleteChannel).mock.calls.map((c) => c[1])).toEqual([
      lost,
    ]);
    expect(summary.cleaned).toBe(1);
  });

  it('削除に失敗したら記録を残して次回やり直す', async () => {
    vi.mocked(fetchStaleCreations).mockResolvedValue(ok([record()]));
    vi.mocked(listGuildChannels).mockResolvedValue(
      ok([{ id: 'cat', name: '', parentId: null, lastMessageId: null }]),
    );
    vi.mocked(deleteChannel).mockResolvedValue(
      err(new DiscordApiError(500, '')),
    );
    await runChannelMaintenance(env, now);
    expect(deleteStaleCreation).not.toHaveBeenCalled();
  });
});

describe('runChannelMaintenance: 1回に収まらない量', () => {
  const NEXT_GM = '01J00000000000000000000004';
  const NEXT_GM_DISCORD = '300000000000000004';
  const members = Array.from({ length: 15 }, (_, index) => `member${index}`);
  const channelsFor = (keeper: string) =>
    Array.from({ length: 25 }, (_, index) =>
      storedChannel(`ch${index}`, {
        kind: index === 0 ? 'text' : 'voice',
        spectator_access: 'write',
        granted: [keeper, ...members].map((id) => ({
          discord_user_id: id,
          access: 'write',
        })),
      }),
    );
  const memberRows = members.map(
    (id): SessionParticipantRow => ({
      ...confirmedPlayer,
      user_id: id,
      participant_type: 'SPECTATOR',
    }),
  );
  let saved: ChannelRecordRow;

  beforeEach(() => {
    saved = record({ channels: channelsFor(GM_DISCORD) });
    vi.mocked(fetchReadyRecords).mockImplementation(async () => ok([saved]));
    vi.mocked(updateRecord).mockImplementation(async (_env, _id, { state }) => {
      if (state) {
        saved = {
          ...saved,
          channels: state.channels,
          synced_members: state.synced,
        };
      }
      return ok(undefined);
    });
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok(memberRows));
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        { user_id: GM, discord_account_id: GM_DISCORD, nickname: 'GM' },
        {
          user_id: NEXT_GM,
          discord_account_id: NEXT_GM_DISCORD,
          nickname: 'NEXT_GM',
        },
        ...members.map((id) => ({
          user_id: id,
          discord_account_id: id,
          nickname: 'id',
        })),
      ]),
    );
  });

  const viewersByChannel = (channels: ChannelRecordRow['channels']) =>
    (parseChannelState({ ...saved, channels }, [])?.channels ?? []).map(
      ({ granted }) => granted.map((grant) => grant.discord_user_id).sort(),
    );

  /** 1回の定期処理で呼んだ Discord の API の回数 */
  const runAndCount = async (at: Date) => {
    const calls = [
      grantMemberPermission,
      revokeMemberPermission,
      deleteChannel,
      listGuildChannels,
      fetchUserVoiceChannelId,
    ].map((api) => vi.mocked(api));
    for (const api of calls) api.mockClear();
    const summary = await runChannelMaintenance(env, at);
    const count = calls.reduce((sum, api) => sum + api.mock.calls.length, 0);
    return { summary, count };
  };

  it('進行役の交代は、次の処理が続きから行い、すべての権限がそろう', async () => {
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ manager_ids: [NEXT_GM], created_by_id: NEXT_GM })]),
    );
    const first = await runAndCount(now);
    expect(first.summary.deferred).toBe(1);
    expect(first.count).toBeLessThan(MAX_SUBREQUESTS);
    const second = await runAndCount(now);
    expect(second.summary.synced).toBe(1);
    expect(viewersByChannel(saved.channels)).toEqual(
      viewersByChannel(channelsFor(NEXT_GM_DISCORD)),
    );
    expect(first.count + second.count).toBe(52);
  });

  it('削除は、次の処理が続きから行い、すべて消えたら記録も消す', async () => {
    saved = { ...saved, delete_after: '2026-12-08T00:00:00Z' };
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    const deleted: string[] = [];
    vi.mocked(deleteChannel).mockImplementation(async (_env, id) => {
      deleted.push(id);
      return ok(undefined);
    });
    const first = await runAndCount(early);
    expect(first.summary.deferred).toBe(1);
    expect(first.count).toBeLessThan(MAX_SUBREQUESTS);
    const second = await runAndCount(early);
    expect(second.summary.deleted).toBe(1);
    expect(deleted).toEqual([
      ...channelsFor(GM_DISCORD).map((channel) => channel.channel_id),
      'cat',
    ]);
    expect(deleteReadyRecord).toHaveBeenCalledTimes(1);
  });
});

describe('runChannelMaintenance: テンプレートの編集機能を出す前の記録', () => {
  const earlier = (assigned: string | null) =>
    record({
      channels: [
        {
          channel_id: 'general',
          name: '一般',
          kind: 'text',
          audience: 'players',
          slot: null,
          assigned_discord_user_id: null,
        },
        {
          channel_id: 'pc1',
          name: 'PC1',
          kind: 'text',
          audience: 'per_player',
          slot: 1,
          assigned_discord_user_id: assigned,
        },
      ],
      synced_members: {
        keepers: [GM_DISCORD],
        players: assigned === null ? [] : [assigned],
        spectators: [],
      },
    });

  it('参加者が増えたら、これまでと同じ権限を付ける', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(ok([earlier(null)]));
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    await runChannelMaintenance(env, now);
    expect(
      vi.mocked(grantMemberPermission).mock.calls.map((call) => call.slice(1)),
    ).toEqual([
      ['general', PL_DISCORD, memberOverwrite('text', 'write')],
      ['pc1', PL_DISCORD, memberOverwrite('text', 'write')],
    ]);
  });

  it('変化が無ければ、権限も記録も変えない', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(ok([earlier(PL_DISCORD)]));
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    await runChannelMaintenance(env, now);
    expect(grantMemberPermission).not.toHaveBeenCalled();
    expect(revokeMemberPermission).not.toHaveBeenCalled();
    expect(updateRecord).not.toHaveBeenCalled();
  });

  it('削除も続けて行う', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([{ ...earlier(PL_DISCORD), delete_after: '2026-12-08T00:00:00Z' }]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'COMPLETED' })]),
    );
    const summary = await runChannelMaintenance(env, early);
    expect(summary.deleted).toBe(1);
  });
});

describe('Cron 設定', () => {
  it('チャンネルの定期処理と、頼まれた削除の Cron が wrangler.jsonc に登録されている', () => {
    const config = readFileSync(
      new URL('../../wrangler.jsonc', import.meta.url),
      'utf8',
    );
    expect(config).toContain(`"${CHANNEL_MAINTENANCE_CRON}"`);
    expect(config).toContain(`"${EVERY_MINUTE_CRON}"`);
  });
});
