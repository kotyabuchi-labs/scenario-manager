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
import { CHANNEL_MAINTENANCE_CRON } from '../../schedules';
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
    assigned_discord_user_id: null,
  },
];

const record = (
  overrides: Partial<ChannelRecordRow> = {},
): ChannelRecordRow => ({
  session_id: SESSION,
  guild_id: GUILD,
  category_id: 'cat',
  category_name: '[日程調整中]卓A',
  channels: CHANNELS,
  synced_members: { keepers: [GM_DISCORD], players: [], spectators: [] },
  delete_after: null,
  created_at: '2026-12-01T00:00:00Z',
  ...overrides,
});

const session = (
  overrides: Partial<ChannelSessionRow> = {},
): ChannelSessionRow => ({
  game_session_id: SESSION,
  session_name: '卓A',
  session_phase: 'RECRUITING',
  schedule_phase: 'ADJUSTING',
  keeper_id: GM,
  created_by_id: GM,
  recruited_player_count: 1,
  max_participant_count: 1,
  ...overrides,
});

const confirmedPlayer: SessionParticipantRow = {
  session_id: SESSION,
  user_id: PL,
  participant_type: 'PLAYER',
  approved_at: '2026-12-02T00:00:00Z',
  created_at: '2026-12-01T00:00:00Z',
};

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
      { user_id: GM, discord_account_id: GM_DISCORD },
      { user_id: PL, discord_account_id: PL_DISCORD },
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
      expect.any(BigInt),
    );
    expect(grantMemberPermission).toHaveBeenCalledWith(
      env,
      'pc1',
      PL_DISCORD,
      expect.any(BigInt),
    );
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      SESSION,
      expect.objectContaining({
        syncedMembers: {
          keepers: [GM_DISCORD],
          players: [PL_DISCORD],
          spectators: [],
        },
        channels: expect.arrayContaining([
          expect.objectContaining({
            channel_id: 'pc1',
            assigned_discord_user_id: PL_DISCORD,
          }),
        ]),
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
      SESSION,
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
      SESSION,
      expect.objectContaining({
        syncedMembers: { keepers: [GM_DISCORD], players: [], spectators: [] },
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
              ? { ...channel, audience: 'members' }
              : channel,
          ),
        }),
      ]),
    );
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        { user_id: GM, discord_account_id: GM_DISCORD },
        { user_id: PL, discord_account_id: PL_DISCORD },
        { user_id: spectator, discord_account_id: spectatorDiscord },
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
      SESSION,
      expect.objectContaining({
        syncedMembers: {
          keepers: [GM_DISCORD],
          players: [],
          spectators: [spectatorDiscord],
        },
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
      expect.any(BigInt),
    );
  });

  it('手動で消されたチャンネルへの操作は成功扱いにする', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    vi.mocked(grantMemberPermission).mockResolvedValue(err(notFound(10003)));
    await runChannelMaintenance(env, now);
    expect(updateRecord).toHaveBeenCalledWith(
      env,
      SESSION,
      expect.objectContaining({
        syncedMembers: expect.objectContaining({ players: [PL_DISCORD] }),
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
    expect(patch?.syncedMembers?.players).toEqual([PL_DISCORD]);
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

  it('権限不足などで失敗したら記録を更新せず、次回やり直す', async () => {
    vi.mocked(fetchConfirmedMembersOf).mockResolvedValue(ok([confirmedPlayer]));
    vi.mocked(grantMemberPermission).mockResolvedValue(
      err(new DiscordApiError(403, '{"code":50013}')),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(updateRecord).not.toHaveBeenCalled();
    expect(touchRecords).toHaveBeenCalledWith(env, [SESSION], now);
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
      SESSION,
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
      SESSION,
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
      SESSION,
      { deleteAfter: new Date(retriedAt.getTime() + DELETE_GRACE_MS) },
      retriedAt,
    );
    expect(summary.deletionScheduled).toBe(1);
  });

  it('予告先のテキストチャンネルが無ければ削除予定を入れない', async () => {
    vi.mocked(fetchReadyRecords).mockResolvedValue(
      ok([
        record({
          channels: [
            {
              channel_id: 'voice',
              name: 'ボイス',
              kind: 'voice',
              audience: 'players',
              slot: null,
              assigned_discord_user_id: null,
            },
          ],
        }),
      ]),
    );
    vi.mocked(fetchChannelSessions).mockResolvedValue(
      ok([session({ session_phase: 'CANCELLED' })]),
    );
    const summary = await runChannelMaintenance(env, now);
    expect(sendChannelMessage).not.toHaveBeenCalled();
    expect(updateRecord).not.toHaveBeenCalledWith(
      env,
      SESSION,
      expect.objectContaining({ deleteAfter: expect.any(Date) }),
      expect.anything(),
    );
    expect(summary.deletionScheduled).toBe(0);
    expect(touchRecords).toHaveBeenCalledWith(env, [SESSION], now);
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
    expect(deleteReadyRecord).toHaveBeenCalledWith(env, SESSION);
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
      SESSION,
      { channels: [CHANNELS[1]] },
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
    const voice: StoredChannel = {
      channel_id: 'vc',
      name: '全体会議',
      kind: 'voice',
      audience: 'members',
      slot: null,
      assigned_discord_user_id: null,
    };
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
    const voice: StoredChannel = {
      channel_id: 'vc',
      name: '全体会議',
      kind: 'voice',
      audience: 'members',
      slot: null,
      assigned_discord_user_id: null,
    };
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
      SESSION,
      expect.objectContaining({ deleteAfter: null }),
      now,
    );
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

describe('Cron 設定', () => {
  it('チャンネル定期処理の Cron が wrangler.jsonc に登録されている', () => {
    const config = readFileSync(
      new URL('../../wrangler.jsonc', import.meta.url),
      'utf8',
    );
    expect(config).toContain(`"${CHANNEL_MAINTENANCE_CRON}"`);
  });
});
