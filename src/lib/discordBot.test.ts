import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkBotPermissions,
  createSessionChannels,
  findMissingMembers,
  listGuildChoices,
  startChannelDeletion,
} from './discordBot';

const { getCloudflareContext, logWarn, logError } = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  logWarn: vi.fn(),
  logError: vi.fn(),
}));

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    warn: (text: readonly string[], ...values: unknown[]) =>
      logWarn(String.raw({ raw: text }, ...values)),
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const SESSION_ID = '01K00000000000000000000001';

beforeEach(() => {
  logWarn.mockClear();
  logError.mockClear();
});

describe('チャンネルの削除を Bot に始めさせる', () => {
  it('結び付けた Bot に、セッションの ID を渡して呼ぶ', async () => {
    const bot = { startRequestedDeletion: vi.fn(async () => {}) };
    getCloudflareContext.mockReturnValue({ env: { DISCORD_BOT: bot } });
    await startChannelDeletion(SESSION_ID);
    expect(bot.startRequestedDeletion).toHaveBeenCalledExactlyOnceWith(
      SESSION_ID,
    );
    expect(logWarn).not.toHaveBeenCalled();
  });

  it(
    '呼び出せなくても投げず、理由を記録する',
    { meta: { commonEvidence: ['session-channel-deletion-bot-call'] } },
    async () => {
      const causes = [
        {
          cause: 'Bot との結び付けがありません',
          context: () => ({ env: {} }),
        },
        {
          cause: 'Worker の外です',
          context: () => {
            throw new Error('Worker の外です');
          },
        },
        {
          cause: '呼び出しの失敗',
          context: () => ({
            env: {
              DISCORD_BOT: {
                startRequestedDeletion: async () => {
                  throw new Error('呼び出しの失敗');
                },
              },
            },
          }),
        },
      ];
      for (const { cause, context } of causes) {
        logWarn.mockClear();
        getCloudflareContext.mockImplementation(context);
        await expect(startChannelDeletion(SESSION_ID)).resolves.toBeUndefined();
        expect(logWarn).toHaveBeenCalledExactlyOnceWith(
          expect.stringContaining(cause),
        );
      }
    },
  );
});

describe('作成先のサーバーを Bot に聞く', () => {
  const USER_ID = '01K00000000000000000000002';

  it('頼んだ人と続きの位置を渡し、Bot の返事をそのまま返す', async () => {
    const answer = { success: false, error: { code: 'DISCORD_NOT_LINKED' } };
    const bot = { listGuildChoices: vi.fn(async () => answer) };
    getCloudflareContext.mockReturnValue({ env: { DISCORD_BOT: bot } });
    expect(await listGuildChoices(USER_ID, '900')).toBe(answer);
    expect(bot.listGuildChoices).toHaveBeenCalledExactlyOnceWith(
      USER_ID,
      '900',
    );
  });

  it(
    '呼び出せないと、原因を記録して失敗を返す',
    { meta: { commonEvidence: ['session-channel-guilds-bot-call'] } },
    async () => {
      getCloudflareContext.mockReturnValue({
        env: {
          DISCORD_BOT: {
            listGuildChoices: async () => {
              throw new Error('呼び出しの失敗');
            },
          },
        },
      });
      expect(await listGuildChoices(USER_ID, null)).toMatchObject({
        success: false,
        error: { code: 'UNAVAILABLE' },
      });
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('呼び出しの失敗'),
      );
    },
  );
});

describe('権限の確認と作成を Bot に頼む', () => {
  const USER_ID = '01K00000000000000000000002';
  const input = {
    sessionId: SESSION_ID,
    guildId: '900',
    templateId: null,
    appUserId: USER_ID,
  };

  it('頼んだ内容を渡し、Bot の返事をそのまま返す', async () => {
    const answer = { success: false, error: { code: 'FORBIDDEN' } };
    const bot = {
      checkBotPermissions: vi.fn(async () => answer),
      createSessionChannels: vi.fn(async () => answer),
      findMissingMembers: vi.fn(async () => answer),
    };
    getCloudflareContext.mockReturnValue({ env: { DISCORD_BOT: bot } });
    expect(await checkBotPermissions(USER_ID, '900')).toBe(answer);
    expect(bot.checkBotPermissions).toHaveBeenCalledExactlyOnceWith(
      USER_ID,
      '900',
    );
    expect(await createSessionChannels(input)).toBe(answer);
    expect(bot.createSessionChannels).toHaveBeenCalledExactlyOnceWith(input);
    expect(await findMissingMembers(input, 36)).toBe(answer);
    expect(bot.findMissingMembers).toHaveBeenCalledExactlyOnceWith(input, 36);
  });

  const expectUnreachable = async (
    run: () => Promise<unknown>,
    code: string,
  ) => {
    const fail = async () => {
      throw new Error('呼び出しの失敗');
    };
    getCloudflareContext.mockReturnValue({
      env: {
        DISCORD_BOT: {
          checkBotPermissions: fail,
          createSessionChannels: fail,
          findMissingMembers: fail,
        },
      },
    });
    expect(await run()).toMatchObject({
      success: false,
      error: { code },
    });
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('呼び出しの失敗'),
    );
  };

  it(
    '権限の確認を呼び出せないと、原因を記録して失敗を返す',
    { meta: { commonEvidence: ['session-channel-permissions-bot-call'] } },
    () =>
      expectUnreachable(
        () => checkBotPermissions(USER_ID, '900'),
        'UNAVAILABLE',
      ),
  );

  it(
    '入れない人の確認を呼び出せないと、原因を記録して失敗を返す',
    { meta: { commonEvidence: ['session-channel-members-bot-call'] } },
    () => expectUnreachable(() => findMissingMembers(input, 0), 'UNAVAILABLE'),
  );

  it(
    '作成の返事が届かないと、原因を記録し、作れたか分からないことを返す',
    { meta: { commonEvidence: ['session-channel-creation-bot-call'] } },
    () => expectUnreachable(() => createSessionChannels(input), 'UNREACHABLE'),
  );
});
