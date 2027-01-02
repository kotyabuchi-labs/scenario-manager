import { beforeEach, describe, expect, it, vi } from 'vitest';

import { listChannelGuildsAction } from '../actions';

import { getCurrentUserId } from '@/lib/currentUser';
import { listGuildChoices } from '@/lib/discordBot';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/discordBot', () => ({ listGuildChoices: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const SESSION_ID = '01K00000000000000000000001';
const MANAGER_ID = '01J00000000000000000000009';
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
type Operation = typeof guilds;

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
  vi.mocked(listGuildChoices).mockReset();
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
