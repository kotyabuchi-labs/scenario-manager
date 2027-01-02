import { ChannelType } from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { log } from '../../__tests__/recordedLogger';
import {
  createGuildChannel,
  DiscordApiError,
  deleteChannel,
  listGuildChannels,
} from '../../discordApi';
import { fetchGuildAccess, fetchGuildMemberIds } from '../guildAccess';
import {
  acquireCreationLock,
  completeCreation,
  fetchConfirmedMembers,
  fetchCreationSession,
  fetchDiscordIds,
  fetchRequester,
  recordCategory,
  recordCategoryName,
  releaseCreationLock,
} from '../repository';
import { createSessionChannels, findMissingMembers } from '../service';
import { grantsOf, slotsOf } from './storedChannel';

import { err, ok } from '@/types/result';

import type { Json } from '@/db/types';
import type { DiscordBotEnv } from '../../env';
import type { CreationSessionRow } from '../repository';
import type { CreateSessionChannelsInput } from '../types';

vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});
vi.mock('../repository', () => ({
  acquireCreationLock: vi.fn(),
  completeCreation: vi.fn(),
  fetchCreationSession: vi.fn(),
  fetchConfirmedMembers: vi.fn(),
  fetchDiscordIds: vi.fn(),
  fetchRequester: vi.fn(),
  recordCategory: vi.fn(),
  recordCategoryName: vi.fn(),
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
  listGuildChannels: vi.fn(),
}));

const env = {
  DISCORD_APPLICATION_ID: '200000000000000001',
  DISCORD_BOT_TOKEN: 'secret-bot-token',
} as DiscordBotEnv;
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

const session = (
  overrides: Partial<CreationSessionRow> = {},
): CreationSessionRow => ({
  game_session_id: SESSION,
  session_name: '卓A',
  session_phase: 'RECRUITING',
  schedule_phase: 'ADJUSTING',
  manager_ids: [GM],
  created_by_id: GM,
  max_participant_count: 5,
  remaining_seat_count: 1,
  schedule_date: null,
  game_schedule_time_blocks: [],
  session_channel_templates: null,
  ...overrides,
});

let channelSeq = 0;
/** Discord に残っているチャンネル（ID → 親カテゴリの ID） */
let guildChannels: Map<string, string | null>;
/** DB にある作成の記録。無ければ null */
let creationRecord: {
  isReady: boolean;
  categoryId: string | null;
  categoryName: string | null;
} | null;

const resetMocks = () => {
  vi.resetAllMocks();
  channelSeq = 0;
  guildChannels = new Map([['someone-elses-channel', null]]);
  vi.mocked(fetchCreationSession).mockResolvedValue(ok(session()));
  vi.mocked(fetchConfirmedMembers).mockResolvedValue(
    ok([
      {
        user_id: PL,
        participant_type: 'PLAYER',
        approved_at: '2026-12-01T00:00:00Z',
        created_at: '2026-12-01T00:00:00Z',
        session_player_slots: null,
      },
    ]),
  );
  vi.mocked(fetchRequester).mockResolvedValue(
    ok({
      discord_account_id: '300000000000000002',
      discord_channel_templates: [],
    }),
  );
  vi.mocked(fetchDiscordIds).mockResolvedValue(
    ok([
      {
        user_id: GM,
        discord_account_id: '300000000000000002',
        nickname: '灯台守',
      },
      {
        user_id: PL,
        discord_account_id: '300000000000000003',
        nickname: 'ミナト',
      },
    ]),
  );
  vi.mocked(fetchGuildAccess).mockResolvedValue(
    ok({ guildName: 'TRPG 鯖', canManageChannels: true }),
  );
  vi.mocked(fetchGuildMemberIds).mockResolvedValue(
    ok(new Set(['300000000000000003'])),
  );
  creationRecord = null;
  vi.mocked(acquireCreationLock).mockImplementation(async () => {
    creationRecord = { isReady: false, categoryId: null, categoryName: null };
    return ok({ status: 'ACQUIRED' });
  });
  vi.mocked(recordCategory).mockImplementation(async (_env, _id, id) => {
    if (creationRecord) {
      creationRecord = { ...creationRecord, isReady: false, categoryId: id };
    }
    return ok(undefined);
  });
  vi.mocked(recordCategoryName).mockImplementation(
    async (_env, _id, categoryName) => {
      if (creationRecord) creationRecord = { ...creationRecord, categoryName };
      return ok(undefined);
    },
  );
  vi.mocked(completeCreation).mockImplementation(async (_env, _id, created) => {
    creationRecord = {
      isReady: true,
      categoryId: created.categoryId,
      categoryName: created.categoryName,
    };
    return ok(undefined);
  });
  vi.mocked(releaseCreationLock).mockImplementation(async () => {
    if (creationRecord?.isReady === false) creationRecord = null;
    return ok(undefined);
  });
  vi.mocked(createGuildChannel).mockImplementation(async (_env, _id, body) => {
    channelSeq += 1;
    const id = `50000000000000000${channelSeq}`;
    guildChannels.set(id, body.parent_id?.toString() ?? null);
    return ok(id);
  });
  vi.mocked(deleteChannel).mockImplementation(async (_env, id) => {
    guildChannels.delete(id);
    return ok(undefined);
  });
  vi.mocked(listGuildChannels).mockImplementation(async () =>
    ok(
      [...guildChannels].map(([id, parentId]) => ({
        id,
        name: '',
        parentId,
        lastMessageId: null,
      })),
    ),
  );
};

beforeEach(resetMocks);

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
        state: {
          channels: expect.arrayContaining([
            expect.objectContaining({
              channel_id: '500000000000000003',
              name: 'PC1',
              slot: 1,
              granted: grantsOf({
                '300000000000000002': 'write',
                '300000000000000003': 'write',
              }),
            }),
          ]),
          synced: {
            keepers: ['300000000000000002'],
            slots: slotsOf({ 1: PL }),
          },
        },
      }),
      now,
    );
    expect(result).toEqual(
      ok({
        guildId: GUILD,
        categoryId: '500000000000000001',
        channelUrl: `https://discord.com/channels/${GUILD}/500000000000000002`,
        templateName: 'シンプル',
        playerChannelCount: 2,
        pendingMembers: { notInGuild: [], notLinked: [], unchecked: [] },
      }),
    );
    expect(recordCategory).toHaveBeenCalledWith(
      env,
      SESSION,
      '500000000000000001',
      now,
    );
  });

  it('サーバーに参加していない参加者には権限を付けず、名前を返す', async () => {
    vi.mocked(fetchGuildMemberIds).mockResolvedValue(ok(new Set()));
    const result = await createSessionChannels(env, request(), now);
    const pc1 = vi
      .mocked(createGuildChannel)
      .mock.calls.find((call) => call[2].name === 'PC1')?.[2];
    expect(JSON.stringify(pc1?.permission_overwrites)).not.toContain(
      '300000000000000003',
    );
    expect(result).toEqual(
      ok(
        expect.objectContaining({
          pendingMembers: {
            notInGuild: ['ミナト'],
            notLinked: [],
            unchecked: [],
          },
        }),
      ),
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
    expect(fetchCreationSession).not.toHaveBeenCalled();
  });

  const createWithOwnTemplate = (channels: unknown) => {
    vi.mocked(fetchRequester).mockResolvedValue(
      ok({
        discord_account_id: '300000000000000002',
        discord_channel_templates: isNil(channels)
          ? []
          : [{ name: '自分の構成', channels: channels as Json }],
      }),
    );
    return createSessionChannels(
      env,
      request({ templateId: '01J00000000000000000000010' }),
      now,
    );
  };

  it(
    '自分のテンプレートの並び順どおりに、その名前と種類のチャンネルを作る',
    {
      meta: {
        criteria: [
          'discord.channels.create.as-template',
          'discord.channels.create.per-player',
        ],
      },
    },
    async () => {
      const result = await createWithOwnTemplate([
        {
          name: '雑談',
          kind: 'voice',
          isPerPlayer: false,
          playerAccess: 'write',
          spectatorAccess: 'write',
          target: 'all',
          slots: [],
        },
        {
          name: 'HO',
          kind: 'text',
          isPerPlayer: true,
          playerAccess: 'read',
          spectatorAccess: 'hidden',
          target: 'all',
          slots: [],
        },
        {
          name: '一般',
          kind: 'text',
          isPerPlayer: false,
          playerAccess: 'write',
          spectatorAccess: 'hidden',
          target: 'all',
          slots: [],
        },
      ]);
      expect(result.success).toBe(true);
      const created = vi
        .mocked(createGuildChannel)
        .mock.calls.map(([, , body]) => [body.name, body.type]);
      // 確定した PL 1人と空席1つで、2人分を作る
      expect(created).toEqual([
        ['[日程調整中]卓A', ChannelType.GuildCategory],
        ['雑談', ChannelType.GuildVoice],
        ['HO1', ChannelType.GuildText],
        ['HO2', ChannelType.GuildText],
        ['一般', ChannelType.GuildText],
      ]);
    },
  );

  it('見つからないテンプレートでは作らず、選び直しを促す', async () => {
    const result = await createWithOwnTemplate(null);
    expect(result).toMatchObject({
      success: false,
      error: {
        code: 'TEMPLATE_NOT_FOUND',
        message: expect.stringContaining('選び直してください'),
      },
    });
    expect(acquireCreationLock).not.toHaveBeenCalled();
  });

  it('いまの規則に合わないテンプレートでは作らず、保存し直しを促す', async () => {
    const result = await createWithOwnTemplate([]);
    expect(result).toMatchObject({
      success: false,
      error: {
        code: 'TEMPLATE_INVALID',
        message: expect.stringContaining('保存し直すか'),
      },
    });
    expect(acquireCreationLock).not.toHaveBeenCalled();
  });

  it('確定した日程があれば、カテゴリの名前に入れる', async () => {
    vi.mocked(fetchCreationSession).mockResolvedValue(
      ok(
        session({
          schedule_phase: 'CONFIRMED',
          game_schedule_time_blocks: [{ start_at: '2026-12-19T11:00:00Z' }],
        }),
      ),
    );
    await createSessionChannels(env, request(), now);
    expect(creationRecord?.categoryName).toBe('[12/19]卓A');
  });

  /** 3つ目のチャンネルの作成だけ失敗させる */
  const failThirdCreation = (error: Error, isCreated = false) => {
    const create = vi.mocked(createGuildChannel).getMockImplementation();
    vi.mocked(createGuildChannel).mockImplementation(async (...args) => {
      if (channelSeq !== 2) return create?.(...args) ?? err(error);
      if (isCreated) await create?.(...args);
      return err(error);
    });
  };

  it('途中で失敗したら作ったチャンネルを消し、再試行できるようにする', async () => {
    failThirdCreation(new DiscordApiError(403, 'Missing Permissions'));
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

  it(
    '途中で失敗したら、作ったチャンネルをすべて消すか、片付けを再開できる記録を残す',
    { meta: { criteria: ['discord.error.channel-recovery'] } },
    async () => {
      const failures: Record<string, () => void> = {
        作成を断られた: () =>
          failThirdCreation(new DiscordApiError(500, 'error')),
        作成の応答だけが届かなかった: () =>
          failThirdCreation(new Error('timeout'), true),
        作成の途中で例外が起きた: () => {
          const create = vi.mocked(createGuildChannel).getMockImplementation();
          vi.mocked(createGuildChannel).mockImplementation(async (...args) => {
            if (channelSeq === 2) throw new Error('boom');
            return create?.(...args) ?? err(new Error('boom'));
          });
        },
        カテゴリを記録できなかった: () => {
          vi.mocked(recordCategory).mockResolvedValueOnce(
            err(new Error('db down')),
          );
        },
        作成の結果を記録できなかった: () => {
          vi.mocked(completeCreation).mockResolvedValue(
            err(new Error('db down')),
          );
        },
        作成の結果を記録した応答だけが届かなかった: () => {
          const complete = vi.mocked(completeCreation).getMockImplementation();
          vi.mocked(completeCreation).mockImplementation(async (...args) => {
            await complete?.(...args);
            return err(new Error('timeout'));
          });
        },
      };
      const cleanups: Record<string, () => void> = {
        片付けられる: () => {},
        消せないチャンネルがある: () => {
          vi.mocked(deleteChannel).mockResolvedValue(
            err(new DiscordApiError(500, 'error')),
          );
        },
        残りを確かめられない: () => {
          vi.mocked(listGuildChannels).mockResolvedValue(
            err(new DiscordApiError(500, 'error')),
          );
        },
      };

      for (const [failure, fail] of Object.entries(failures)) {
        for (const [cleanup, setCleanup] of Object.entries(cleanups)) {
          resetMocks();
          fail();
          setCleanup();
          const result = await createSessionChannels(env, request(), now);

          const label = `${failure}・${cleanup}`;
          expect(result.success, label).toBe(false);
          if (cleanup === '片付けられる') {
            expect([...guildChannels.keys()], label).toEqual([
              'someone-elses-channel',
            ]);
            expect(creationRecord, label).toBeNull();
          } else {
            // カテゴリは消さず、定期処理が続きを片付けるための記録も残す
            expect(guildChannels.has('500000000000000001'), label).toBe(true);
            expect(creationRecord, label).toMatchObject({
              isReady: false,
              categoryId: '500000000000000001',
            });
          }
        }
      }

      // カテゴリを作れたか分からないときは、定期処理が探せるように名前を残す
      resetMocks();
      vi.mocked(createGuildChannel).mockResolvedValue(
        err(new Error('timeout')),
      );
      await createSessionChannels(env, request(), now);
      expect(creationRecord).toEqual({
        isReady: false,
        categoryId: null,
        categoryName: '[日程調整中]卓A',
      });
    },
  );

  it('カテゴリを含めて8件まではその場で消し、9件からは記録を残して定期処理に任せる', async () => {
    // カテゴリ・一般・全体会議の3件に、PC 別のチャンネルが加わる
    for (const [playerCount, isDeleted] of [
      [5, true],
      [6, false],
    ] as const) {
      resetMocks();
      // 確定した PL が1人いる
      vi.mocked(fetchCreationSession).mockResolvedValue(
        ok(session({ remaining_seat_count: playerCount - 1 })),
      );
      vi.mocked(completeCreation).mockResolvedValue(err(new Error('db down')));
      await createSessionChannels(env, request(), now);
      expect(deleteChannel).toHaveBeenCalledTimes(isDeleted ? 8 : 0);
      if (isDeleted) {
        expect(creationRecord).toBeNull();
      } else {
        expect(creationRecord).toMatchObject({
          isReady: false,
          categoryId: '500000000000000001',
        });
      }
    }
  });

  it('片付けの記録もできなければ、作成済みかもしれないチャンネルを消さない', async () => {
    vi.mocked(recordCategory)
      .mockResolvedValueOnce(ok(undefined))
      .mockResolvedValueOnce(err(new Error('db down')));
    vi.mocked(completeCreation).mockResolvedValue(err(new Error('timeout')));
    await createSessionChannels(env, request(), now);
    expect(deleteChannel).not.toHaveBeenCalled();
    expect(releaseCreationLock).not.toHaveBeenCalled();
  });

  it('カテゴリの名前を記録できなければ、カテゴリを作らずに失敗にする', async () => {
    vi.mocked(recordCategoryName).mockResolvedValue(err(new Error('timeout')));
    const result = await createSessionChannels(env, request(), now);
    expect(result).toMatchObject({
      success: false,
      error: { code: 'UNAVAILABLE' },
    });
    expect(createGuildChannel).not.toHaveBeenCalled();
    expect(creationRecord).toBeNull();
  });
});

describe('findMissingMembers', () => {
  const discordIdOf = (index: number) => `3000000000000001${10 + index}`;
  /** GM と、連携済みのプレイヤーの行 */
  const joinPlayers = (count: number, unlinked: string[] = []) => {
    const players = Array.from({ length: count }, (_, index) => ({
      user_id: `01J000000000000000000001${String(index).padStart(2, '0')}`,
      discord_account_id: discordIdOf(index),
      nickname: `PL${index}`,
    }));
    vi.mocked(fetchDiscordIds).mockResolvedValue(
      ok([
        {
          user_id: GM,
          discord_account_id: '300000000000000002',
          nickname: '灯台守',
        },
        ...players,
        ...unlinked.map((nickname, index) => ({
          user_id: `01J000000000000000000002${String(index).padStart(2, '0')}`,
          discord_account_id: null,
          nickname,
        })),
      ]),
    );
    vi.mocked(fetchConfirmedMembers).mockResolvedValue(
      ok(
        players.map(({ user_id }) => ({
          user_id,
          participant_type: 'PLAYER',
          approved_at: '2026-12-01T00:00:00Z',
          created_at: '2026-12-01T00:00:00Z',
          session_player_slots: null,
        })),
      ),
    );
  };

  it('サーバーにいない人と Discord 未連携の人を分けて返し、作成中の記録を取らない', async () => {
    joinPlayers(2, ['しおり']);
    vi.mocked(fetchGuildMemberIds).mockResolvedValue(
      ok(new Set([discordIdOf(1)])),
    );
    expect(await findMissingMembers(env, request(), 0)).toEqual(
      ok({ notInGuild: ['PL0'], notLinked: ['しおり'], nextOffset: null }),
    );
    expect(acquireCreationLock).not.toHaveBeenCalled();
    expect(createGuildChannel).not.toHaveBeenCalled();
  });

  it('36人を超える分は、続きの位置を返して次の呼び出しで確かめ、未連携の人は繰り返さない', async () => {
    joinPlayers(37, ['しおり']);
    vi.mocked(fetchGuildMemberIds).mockResolvedValue(ok(new Set()));
    const first = await findMissingMembers(env, request(), 0);
    expect(first.success && first.data.notInGuild).toHaveLength(36);
    expect(first).toMatchObject({
      data: { notLinked: ['しおり'], nextOffset: 36 },
    });
    expect(await findMissingMembers(env, request(), 36)).toEqual(
      ok({ notInGuild: ['PL36'], notLinked: [], nextOffset: null }),
    );
  });

  it('主催者でない人・権限の無い人・形の違う入力には、参加者の名前を返さない', async () => {
    joinPlayers(1);
    vi.mocked(fetchGuildMemberIds).mockResolvedValue(ok(new Set()));
    expect(
      await findMissingMembers(env, request({ appUserId: STRANGER }), 0),
    ).toMatchObject({ success: false, error: { code: 'FORBIDDEN' } });
    expect(await findMissingMembers(env, request(), -1)).toMatchObject({
      success: false,
      error: { code: 'INVALID_INPUT' },
    });
    vi.mocked(fetchGuildAccess).mockResolvedValue(ok(null));
    expect(await findMissingMembers(env, request(), 0)).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });
    expect(fetchGuildMemberIds).not.toHaveBeenCalled();
  });

  it('参加を確かめられなければ、入れない人がいないことにせず失敗を返す', async () => {
    joinPlayers(1);
    vi.mocked(fetchGuildMemberIds).mockResolvedValue(
      err(new DiscordApiError(503, 'x')),
    );
    expect(await findMissingMembers(env, request(), 0)).toMatchObject({
      success: false,
      error: { code: 'UNAVAILABLE' },
    });
  });

  it(
    '確かめられなかった理由とセッションを記録し、Bot のトークンは残さない',
    { meta: { commonEvidence: ['bot-missing-members-log'] } },
    async () => {
      log.mockClear();
      joinPlayers(1);
      const unavailable = err(new DiscordApiError(503, 'x'));
      vi.mocked(fetchGuildMemberIds).mockResolvedValue(unavailable);
      await findMissingMembers(env, request(), 0);
      vi.mocked(fetchGuildAccess).mockResolvedValue(unavailable);
      await findMissingMembers(env, request(), 0);
      vi.mocked(fetchConfirmedMembers).mockResolvedValue(unavailable);
      await findMissingMembers(env, request(), 0);
      const lines = log.mock.calls.map(String);
      expect(lines).toHaveLength(3);
      for (const line of lines) {
        expect(line).toContain(SESSION);
        expect(line).toContain('503');
        expect(line).not.toContain(env.DISCORD_BOT_TOKEN);
      }
    },
  );
});
