import { beforeEach, describe, expect, it, vi } from 'vitest';

import { startChannelDeletion } from './discordBot';

const { getCloudflareContext, logWarn } = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  logWarn: vi.fn(),
}));

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    warn: (text: readonly string[], ...values: unknown[]) =>
      logWarn(String.raw({ raw: text }, ...values)),
  }),
}));

const SESSION_ID = '01K00000000000000000000001';

beforeEach(() => {
  logWarn.mockClear();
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
