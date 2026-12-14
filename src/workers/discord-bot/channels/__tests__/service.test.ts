import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createGuildChannel,
  DiscordApiError,
  deleteChannel,
} from '../../discordApi';
import { fetchGuildAccess, fetchGuildMemberIds } from '../guildAccess';
import {
  acquireCreationLock,
  completeCreation,
  fetchChannelSession,
  fetchConfirmedMembers,
  fetchDiscordIds,
  fetchScheduleStarts,
  fetchSetupGuildIds,
  fetchUserDiscordId,
  recordCategory,
  releaseCreationLock,
} from '../repository';
import { createSessionChannels, listManageableGuilds } from '../service';

import { err, ok } from '@/types/result';

import type { DiscordBotEnv } from '../../env';
import type { CreateSessionChannelsInput } from '../types';

vi.mock('../repository', () => ({
  acquireCreationLock: vi.fn(),
  completeCreation: vi.fn(),
  fetchChannelSession: vi.fn(),
  fetchConfirmedMembers: vi.fn(),
  fetchDiscordIds: vi.fn(),
  fetchScheduleStarts: vi.fn(),
  fetchSetupGuildIds: vi.fn(),
  fetchUserDiscordId: vi.fn(),
  recordCategory: vi.fn(),
  releaseCreationLock: vi.fn(),
}));
vi.mock('../guildAccess', () => ({
  fetchGuildAccess: vi.fn(),
  fetchGuildMemberIds: vi.fn(),
}));
vi.mock('../../discordApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../discordApi')>()),
  createGuildChannel: vi.fn(),
  deleteChannel: vi.fn(),
}));

const env = { DISCORD_APPLICATION_ID: '200000000000000001' } as DiscordBotEnv;
const SESSION = '01J00000000000000000000001';
const GM = '01J00000000000000000000002';
const PL = '01J00000000000000000000003';
const STRANGER = '01J00000000000000000000009';
const GUILD = '100000000000000001';
const now = new Date('2026-12-09T03:00:00Z');

const request = (
  overrides: Partial<CreateSessionChannelsInput> = {},
): CreateSessionChannelsInput => ({
  sessionId: SESSION,
  guildId: GUILD,
  templateId: 'simple',
  appUserId: GM,
  ...overrides,
});

let channelSeq = 0;

beforeEach(() => {
  vi.resetAllMocks();
  channelSeq = 0;
  vi.mocked(fetchChannelSession).mockResolvedValue(
    ok({
      game_session_id: SESSION,
      session_name: '卓A',
      session_phase: 'RECRUITING',
      schedule_phase: 'ADJUSTING',
      keeper_id: GM,
      created_by_id: GM,
      recruited_player_count: 2,
      max_participant_count: 5,
    }),
  );
  vi.mocked(fetchConfirmedMembers).mockResolvedValue(
    ok([
      {
        user_id: PL,
        participant_type: 'PLAYER',
        approved_at: '2026-12-01T00:00:00Z',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]),
  );
  vi.mocked(fetchUserDiscordId).mockResolvedValue(ok('300000000000000002'));
  vi.mocked(fetchDiscordIds).mockResolvedValue(
    ok([
      { user_id: GM, discord_account_id: '300000000000000002' },
      { user_id: PL, discord_account_id: '300000000000000003' },
    ]),
  );
  vi.mocked(fetchScheduleStarts).mockResolvedValue(ok([]));
  vi.mocked(fetchGuildAccess).mockResolvedValue(
    ok({ guildName: 'TRPG 鯖', canManageChannels: true }),
  );
  vi.mocked(fetchGuildMemberIds).mockResolvedValue(
    ok(new Set(['300000000000000003'])),
  );
  vi.mocked(acquireCreationLock).mockResolvedValue(ok('ACQUIRED'));
  vi.mocked(recordCategory).mockResolvedValue(ok(undefined));
  vi.mocked(completeCreation).mockResolvedValue(ok(undefined));
  vi.mocked(releaseCreationLock).mockResolvedValue(ok(undefined));
  vi.mocked(deleteChannel).mockResolvedValue(ok(undefined));
  vi.mocked(createGuildChannel).mockImplementation(async () => {
    channelSeq += 1;
    return ok(`50000000000000000${channelSeq}`);
  });
});

describe('createSessionChannels', () => {
  it('カテゴリとテンプレートのチャンネルを作り、記録して最初のテキストチャンネルを返す', async () => {
    const result = await createSessionChannels(env, request(), now);
    // カテゴリ + 一般・PC1・PC2・全体会議
    expect(createGuildChannel).toHaveBeenCalledTimes(5);
    expect(vi.mocked(createGuildChannel).mock.calls[0]?.[2]).toMatchObject({
      name: '[日程調整中]卓A',
    });
    expect(completeCreation).toHaveBeenCalledWith(
      env,
      SESSION,
      expect.objectContaining({
        categoryId: '500000000000000001',
        channels: expect.arrayContaining([
          expect.objectContaining({
            name: 'PC1',
            slot: 1,
            assigned_discord_user_id: '300000000000000003',
          }),
        ]),
      }),
      now,
    );
    expect(result).toEqual(
      ok({
        guildId: GUILD,
        categoryId: '500000000000000001',
        channelUrl: `https://discord.com/channels/${GUILD}/500000000000000002`,
        playerChannelCount: 2,
        skippedMemberCount: 0,
      }),
    );
    expect(recordCategory).toHaveBeenCalledWith(
      env,
      SESSION,
      '500000000000000001',
      now,
    );
  });

  it('サーバーに参加していない参加者には権限を付けず、人数を返す', async () => {
    vi.mocked(fetchGuildMemberIds).mockResolvedValue(ok(new Set()));
    const result = await createSessionChannels(env, request(), now);
    const pc1 = vi
      .mocked(createGuildChannel)
      .mock.calls.find((call) => call[2].name === 'PC1')?.[2];
    expect(JSON.stringify(pc1?.permission_overwrites)).not.toContain(
      '300000000000000003',
    );
    expect(result).toEqual(
      ok(expect.objectContaining({ skippedMemberCount: 1 })),
    );
  });

  it('レート制限なら専用の案内を返す', async () => {
    vi.mocked(createGuildChannel).mockResolvedValue(
      err(new DiscordApiError(429, 'rate limited')),
    );
    const result = await createSessionChannels(env, request(), now);
    expect(result).toEqual(
      err(expect.objectContaining({ code: 'RATE_LIMITED' })),
    );
    expect(releaseCreationLock).toHaveBeenCalled();
  });

  it('想定外の例外でもロックを解放する', async () => {
    vi.mocked(createGuildChannel).mockRejectedValue(new Error('boom'));
    const result = await createSessionChannels(env, request(), now);
    expect(result).toEqual(
      err(expect.objectContaining({ code: 'UNAVAILABLE' })),
    );
    expect(releaseCreationLock).toHaveBeenCalledWith(env, SESSION);
  });

  it('GM・作成者以外は作成できない', async () => {
    const result = await createSessionChannels(
      env,
      request({ appUserId: STRANGER }),
      now,
    );
    expect(result).toEqual(err(expect.objectContaining({ code: 'FORBIDDEN' })));
    expect(acquireCreationLock).not.toHaveBeenCalled();
  });

  it('サーバーでチャンネル管理権限が無ければ作成できない', async () => {
    vi.mocked(fetchGuildAccess).mockResolvedValue(
      ok({ guildName: 'TRPG 鯖', canManageChannels: false }),
    );
    const result = await createSessionChannels(env, request(), now);
    expect(result).toEqual(err(expect.objectContaining({ code: 'FORBIDDEN' })));
    expect(createGuildChannel).not.toHaveBeenCalled();
  });

  it('作成済みなら作らない', async () => {
    vi.mocked(acquireCreationLock).mockResolvedValue(ok('ALREADY_EXISTS'));
    const result = await createSessionChannels(env, request(), now);
    expect(result).toEqual(
      err(expect.objectContaining({ code: 'ALREADY_EXISTS' })),
    );
    expect(createGuildChannel).not.toHaveBeenCalled();
  });

  it('不正なテンプレートは受け付けない', async () => {
    const result = await createSessionChannels(
      env,
      // RPC 越しに不正な値が来た場合を想定する
      {
        ...request(),
        templateId: 'unknown',
      } as unknown as CreateSessionChannelsInput,
      now,
    );
    expect(result).toEqual(
      err(expect.objectContaining({ code: 'INVALID_INPUT' })),
    );
    expect(fetchChannelSession).not.toHaveBeenCalled();
  });

  it('途中で失敗したら作ったチャンネルを消し、再試行できるようにする', async () => {
    vi.mocked(createGuildChannel)
      .mockResolvedValueOnce(ok('500000000000000001'))
      .mockResolvedValueOnce(ok('500000000000000002'))
      .mockResolvedValueOnce(
        err(new DiscordApiError(403, 'Missing Permissions')),
      );
    const result = await createSessionChannels(env, request(), now);
    expect(vi.mocked(deleteChannel).mock.calls.map((call) => call[1])).toEqual([
      '500000000000000002',
      '500000000000000001',
    ]);
    expect(releaseCreationLock).toHaveBeenCalledWith(env, SESSION);
    expect(completeCreation).not.toHaveBeenCalled();
    expect(result).toEqual(
      err(expect.objectContaining({ code: 'BOT_MISSING_PERMISSIONS' })),
    );
  });

  it('記録に失敗したら作ったチャンネルを消す', async () => {
    vi.mocked(completeCreation).mockResolvedValue(err(new Error('db down')));
    const result = await createSessionChannels(env, request(), now);
    expect(deleteChannel).toHaveBeenCalledTimes(5);
    expect(releaseCreationLock).toHaveBeenCalled();
    expect(result).toEqual(
      err(expect.objectContaining({ code: 'UNAVAILABLE' })),
    );
  });
});

describe('listManageableGuilds', () => {
  it('チャンネル管理権限のあるサーバーだけを返し、確認に失敗したサーバーは除く', async () => {
    vi.mocked(fetchSetupGuildIds).mockResolvedValue(
      ok(['100000000000000001', '100000000000000002', '100000000000000003']),
    );
    vi.mocked(fetchGuildAccess)
      .mockResolvedValueOnce(ok({ guildName: 'A', canManageChannels: true }))
      .mockResolvedValueOnce(ok({ guildName: 'B', canManageChannels: false }))
      .mockResolvedValueOnce(err(new Error('timeout')));
    const result = await listManageableGuilds(env, GM);
    expect(result).toEqual(
      ok([{ guildId: '100000000000000001', guildName: 'A' }]),
    );
  });

  it('Discord 未連携なら案内を返す', async () => {
    vi.mocked(fetchSetupGuildIds).mockResolvedValue(ok([]));
    vi.mocked(fetchUserDiscordId).mockResolvedValue(ok(null));
    const result = await listManageableGuilds(env, GM);
    expect(result).toEqual(
      err(expect.objectContaining({ code: 'DISCORD_NOT_LINKED' })),
    );
  });
});
