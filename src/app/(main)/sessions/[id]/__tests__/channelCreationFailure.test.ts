import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkBotPermissionsAction,
  createSessionChannelsAction,
  findMissingMembersAction,
  listChannelGuildsAction,
} from '../actions';
import { getSessionChannelTemplate } from '../channelTemplateAdapter';

import { getCurrentUserId } from '@/lib/currentUser';
import {
  checkBotPermissions,
  createSessionChannels,
  findMissingMembers,
  listGuildChoices,
} from '@/lib/discordBot';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';
import type { SessionChannelTemplate } from '../../interface';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/discordBot', () => ({
  checkBotPermissions: vi.fn(),
  createSessionChannels: vi.fn(),
  findMissingMembers: vi.fn(),
  listGuildChoices: vi.fn(),
}));
vi.mock('../channelTemplateAdapter', () => ({
  getSessionChannelTemplate: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const SESSION_ID = '01K00000000000000000000001';
const MANAGER_ID = '01J00000000000000000000009';
const GUILD_ID = '900000000000000001';
const CAUSE = 'connection to 10.0.0.5 failed';

/** 主催者の確認に、決まった応答を返す DB につなぐ */
const connect = (respond: () => Response) =>
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: { fetch: async () => respond() },
    }),
  );

const guilds = {
  run: (sessionId = SESSION_ID) => listChannelGuildsAction(sessionId),
  bot: vi.mocked(listGuildChoices),
  failed: err({ message: 'サーバーを取得できませんでした' }),
};
const permissions = {
  run: (sessionId = SESSION_ID) =>
    checkBotPermissionsAction(sessionId, GUILD_ID),
  bot: vi.mocked(checkBotPermissions),
  failed: err({ message: 'Botの権限を確認できませんでした' }),
};
const creation = {
  run: (sessionId = SESSION_ID) =>
    createSessionChannelsAction(sessionId, GUILD_ID),
  bot: vi.mocked(createSessionChannels),
  failed: err({ message: 'チャンネルを作成できませんでした' }),
};
const members = {
  run: (sessionId = SESSION_ID) =>
    findMissingMembersAction(sessionId, GUILD_ID),
  bot: vi.mocked(findMissingMembers),
  failed: err({ message: 'チャンネルを作成できませんでした' }),
};
type Operation =
  | typeof guilds
  | typeof permissions
  | typeof creation
  | typeof members;

/** DB に残っている、チャンネルの作成の状態 */
const state = (
  change: Partial<Pick<SessionChannelTemplate, 'isCreating' | 'created'>>,
) =>
  vi.mocked(getSessionChannelTemplate).mockResolvedValue(
    ok({
      templateId: 'simple',
      name: 'かんたん',
      ownerName: null,
      unlinkedUserIds: [],
      isCreating: false,
      created: null,
      ...change,
    }),
  );

const expectViewerReason = async ({ run, bot }: Operation) => {
  for (const reason of [
    'unauthenticated',
    'unregistered',
    'unavailable',
  ] as const) {
    const failure = err({ reason, message: reason });
    vi.mocked(getCurrentUserId).mockResolvedValue(failure);
    expect(await run()).toEqual(failure);
  }
  expect(bot).not.toHaveBeenCalled();
};

const expectManagerCheck = async ({ run, bot, failed }: Operation) => {
  connect(() => Response.json({ message: CAUSE }, { status: 500 }));
  expect(await run()).toEqual(failed);
  expect(logError).toHaveBeenCalledWith(expect.stringContaining(CAUSE));
  expect(logError).toHaveBeenCalledWith(expect.stringContaining(SESSION_ID));
  expect(bot).not.toHaveBeenCalled();
};

beforeEach(() => {
  logError.mockClear();
  vi.mocked(revalidatePath).mockClear();
  vi.mocked(listGuildChoices).mockReset();
  vi.mocked(checkBotPermissions).mockReset();
  vi.mocked(createSessionChannels).mockReset();
  vi.mocked(findMissingMembers).mockReset();
  vi.mocked(getSessionChannelTemplate).mockReset();
  vi.mocked(getCurrentUserId).mockResolvedValue(ok(MANAGER_ID));
  connect(() => Response.json([{ manager_ids: [MANAGER_ID] }]));
});

describe('チャンネルの作成先を取得できないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、Bot を呼ばない',
    { meta: { commonEvidence: ['session-channel-guilds-viewer'] } },
    () => expectViewerReason(guilds),
  );

  it(
    '主催者かどうかを確認できなければ、Bot を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-channel-guilds-manager-check'] } },
    () => expectManagerCheck(guilds),
  );

  it('セッションの ID でない値は、Bot を呼ばずに断る', async () => {
    expect(await guilds.run('unknown')).toEqual(
      err({ message: '無効なセッションIDです' }),
    );
    expect(guilds.bot).not.toHaveBeenCalled();
  });

  it(
    '途中のページで失敗すると、取れた分だけを返さず、Bot の文も出さずに失敗にする',
    { meta: { commonEvidence: ['session-channel-guilds-bot-failure'] } },
    async () => {
      guilds.bot
        .mockResolvedValueOnce(
          ok({
            guilds: [{ guildId: '900', guildName: '夜霧卓', canManage: true }],
            nextCursor: '900',
            botInvite: { applicationId: '200', permissions: '16' },
          }),
        )
        .mockResolvedValueOnce(err({ code: 'UNAVAILABLE', message: CAUSE }));
      expect(await guilds.run()).toEqual(guilds.failed);
      expect(guilds.bot).toHaveBeenCalledTimes(2);
      expect(guilds.bot).toHaveBeenLastCalledWith(MANAGER_ID, '900');
    },
  );

  it('Discord を連携していなければ、失敗ではなく、連携していないことを返す', async () => {
    guilds.bot.mockResolvedValue(
      err({ code: 'DISCORD_NOT_LINKED', message: CAUSE }),
    );
    expect(await guilds.run()).toEqual(ok({ status: 'unlinked' }));
  });
});

describe('Bot の権限を確認できないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、Bot を呼ばない',
    { meta: { commonEvidence: ['session-channel-permissions-viewer'] } },
    () => expectViewerReason(permissions),
  );

  it(
    '主催者かどうかを確認できなければ、Bot を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-channel-permissions-manager-check'] } },
    () => expectManagerCheck(permissions),
  );

  it(
    'Bot が断ったか確かめられなかったときは、Bot の文を出さずに失敗にする',
    { meta: { commonEvidence: ['session-channel-permissions-bot-failure'] } },
    async () => {
      for (const code of [
        'FORBIDDEN',
        'DISCORD_NOT_LINKED',
        'UNAVAILABLE',
      ] as const) {
        permissions.bot.mockResolvedValue(err({ code, message: CAUSE }));
        expect(await permissions.run()).toEqual(permissions.failed);
      }
      expect(permissions.bot).toHaveBeenLastCalledWith(MANAGER_ID, GUILD_ID);
    },
  );
});

describe('入れない人の確認', () => {
  beforeEach(() => state({}));

  it(
    '利用者を確認できない理由をそのまま返し、Bot を呼ばない',
    { meta: { commonEvidence: ['session-channel-members-viewer'] } },
    () => expectViewerReason(members),
  );

  it(
    '主催者かどうかを確認できなければ、Bot を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-channel-members-manager-check'] } },
    () => expectManagerCheck(members),
  );

  it('1回で確かめきれなければ続きを確かめ、入れない人をまとめて返す', async () => {
    members.bot
      .mockResolvedValueOnce(
        ok({ notInGuild: ['ミナト'], notLinked: ['灯台守'], nextOffset: 36 }),
      )
      .mockResolvedValueOnce(
        ok({ notInGuild: ['しおり'], notLinked: [], nextOffset: null }),
      );
    expect(await members.run()).toEqual(
      ok({ notInGuild: ['ミナト', 'しおり'], notLinked: ['灯台守'] }),
    );
    const input = {
      sessionId: SESSION_ID,
      guildId: GUILD_ID,
      templateId: null,
      appUserId: MANAGER_ID,
    };
    expect(members.bot.mock.calls).toEqual([
      [input, 0],
      [input, 36],
    ]);
  });

  it(
    '途中で確かめられなくなると、分かった人だけを返さず、Bot の文も出さずに失敗にする',
    { meta: { commonEvidence: ['session-channel-members-bot-failure'] } },
    async () => {
      members.bot
        .mockResolvedValueOnce(
          ok({ notInGuild: ['ミナト'], notLinked: [], nextOffset: 36 }),
        )
        .mockResolvedValueOnce(err({ code: 'UNAVAILABLE', message: CAUSE }));
      expect(await members.run()).toEqual(members.failed);
      expect(members.bot).toHaveBeenCalledTimes(2);
    },
  );

  it('もう作られているか作成中なら、入れない人を確かめずに先へ進める', async () => {
    state({ isCreating: true });
    expect(await members.run()).toEqual(ok({ notInGuild: [], notLinked: [] }));
    expect(members.bot).not.toHaveBeenCalled();
  });
});

describe('チャンネルを作れないとき', () => {
  it(
    '利用者を確認できない理由をそのまま返し、Bot を呼ばない',
    { meta: { commonEvidence: ['session-channel-creation-viewer'] } },
    () => expectViewerReason(creation),
  );

  it(
    '主催者かどうかを確認できなければ、Bot を呼ばずに失敗を返し、原因を記録する',
    { meta: { commonEvidence: ['session-channel-creation-manager-check'] } },
    () => expectManagerCheck(creation),
  );

  it(
    'Bot が断ると、Bot の文を出さずに失敗にし、画面を変えない',
    { meta: { commonEvidence: ['session-channel-creation-bot-failure'] } },
    async () => {
      creation.bot.mockResolvedValue(
        err({ code: 'NOT_FOUND', message: CAUSE }),
      );
      expect(await creation.run()).toEqual(creation.failed);
      expect(creation.bot).toHaveBeenCalledExactlyOnceWith({
        sessionId: SESSION_ID,
        guildId: GUILD_ID,
        templateId: null,
        appUserId: MANAGER_ID,
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it(
    'Bot の返事が届かないか、ほかの作成が途中なら、作成の状態を読み、進んでいなければ失敗にする',
    { meta: { commonEvidence: ['session-channel-creation-uncertain'] } },
    async () => {
      for (const code of ['UNREACHABLE', 'IN_PROGRESS'] as const) {
        creation.bot.mockResolvedValue(err({ code, message: CAUSE }));
        state({});
        expect(await creation.run()).toEqual(creation.failed);
        vi.mocked(getSessionChannelTemplate).mockResolvedValue(
          err(new Error(CAUSE)),
        );
        expect(await creation.run()).toEqual(creation.failed);
        expect(revalidatePath).not.toHaveBeenCalled();

        state({ isCreating: true });
        expect(await creation.run()).toEqual(ok(undefined));
        expect(revalidatePath).toHaveBeenCalled();
        vi.mocked(revalidatePath).mockClear();
      }
    },
  );

  it('Bot が作れなかったと答えたら、片付けの途中の記録が残っていても失敗にする', async () => {
    state({ isCreating: true });
    creation.bot.mockResolvedValue(
      err({ code: 'UNAVAILABLE', message: CAUSE }),
    );
    expect(await creation.run()).toEqual(creation.failed);
  });

  it('ほかの主催者が先に作り終えていれば、作れたときと同じに画面を変える', async () => {
    creation.bot.mockResolvedValue(
      err({ code: 'ALREADY_EXISTS', message: CAUSE }),
    );
    expect(await creation.run()).toEqual(ok(undefined));
    expect(revalidatePath).toHaveBeenCalled();
  });

  it(
    'Bot の権限が足りなければ、足りない権限を確かめて添える',
    { meta: { commonEvidence: ['session-channel-creation-permissions'] } },
    async () => {
      const message = 'Botの権限が足りず、チャンネルを作成できませんでした';
      const botPermissions = {
        missing: ['接続'],
        botInvite: { applicationId: '200', permissions: '16' },
      };
      creation.bot.mockResolvedValue(
        err({ code: 'BOT_MISSING_PERMISSIONS', message: CAUSE }),
      );
      permissions.bot.mockResolvedValue(ok(botPermissions));
      expect(await creation.run()).toEqual(err({ message, botPermissions }));
      expect(permissions.bot).toHaveBeenCalledExactlyOnceWith(
        MANAGER_ID,
        GUILD_ID,
      );

      permissions.bot.mockResolvedValue(
        err({ code: 'UNAVAILABLE', message: CAUSE }),
      );
      expect(await creation.run()).toEqual(err({ message }));

      // 確かめたら足りていたときは、足す権限が無いので添えない
      permissions.bot.mockResolvedValue(ok({ ...botPermissions, missing: [] }));
      expect(await creation.run()).toEqual(err({ message }));
    },
  );
});
