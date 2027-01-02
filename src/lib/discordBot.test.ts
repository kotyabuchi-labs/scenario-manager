import { beforeEach, describe, expect, it, vi } from 'vitest';

import { listGuildChoices, startChannelDeletion } from './discordBot';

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
