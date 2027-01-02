import { redirect } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadWithdrawalSessions, withdraw } from '../withdrawalActions';

import { getAppLogger } from '@/lib/logger';
import { deleteAllAvatars } from '@/lib/storage/discordAvatar';
import { err, ok } from '@/types/result';

const { rpc, signOut, deleteCookie, setCookie } = vi.hoisted(() => ({
  rpc: vi.fn(),
  signOut: vi.fn(),
  deleteCookie: vi.fn(),
  setCookie: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ delete: deleteCookie, set: setCookie }),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createDbClient: async () => ({ rpc }),
  createClient: async () => ({ auth: { signOut } }),
}));
vi.mock('@/lib/storage/discordAvatar', () => ({ deleteAllAvatars: vi.fn() }));
vi.mock('@/lib/logger', () => {
  const logger = { error: vi.fn() };
  return { getAppLogger: () => logger };
});

const USER_ID = '01KC000000000000000000000A';
const input = {
  withdrawalId: '01KC000000000000000000000B',
  confirmedCancelIds: ['01KC000000000000000000000C'],
};
const FAILED = { success: false, error: { message: '退会できませんでした' } };

type RpcAnswer = { data?: unknown; error?: { code: string; message: string } };
const answerRpc = (answers: Record<string, RpcAnswer>) =>
  rpc.mockImplementation(async (name: string) => ({
    data: null,
    error: null,
    ...answers[name],
  }));
const denied = { code: '28000', message: 'denied' };

describe('withdraw', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signOut.mockResolvedValue({ error: null });
    vi.mocked(deleteAllAvatars).mockResolvedValue(ok(undefined));
    // 実物の redirect は例外を投げるので、そのあとの処理は動かない
    vi.mocked(redirect).mockImplementation(() => {
      throw new Error('NEXT_REDIRECT');
    });
  });

  const expectCleanedUp = () => {
    expect(deleteAllAvatars).toHaveBeenCalledExactlyOnceWith(USER_ID);
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
    expect(deleteCookie).toHaveBeenCalledWith('discord-login');
    expect(setCookie).toHaveBeenCalledWith(
      'push-subscription',
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/');
  };

  it('退会できたら、画像とこのブラウザのログインの跡を消してトップへ移る', async () => {
    answerRpc({ withdraw_current_user: { data: USER_ID } });

    await expect(withdraw(input)).rejects.toThrow('NEXT_REDIRECT');

    expect(rpc).toHaveBeenCalledExactlyOnceWith('withdraw_current_user', {
      p_withdrawal_id: input.withdrawalId,
      p_cancelled_session_ids: input.confirmedCancelIds,
    });
    expectCleanedUp();
  });

  it('前に送った退会が済んでいれば、送り直しも成功にする', async () => {
    answerRpc({
      withdraw_current_user: { error: denied },
      find_withdrawal: { data: USER_ID },
    });

    await expect(withdraw(input)).rejects.toThrow('NEXT_REDIRECT');

    expect(rpc).toHaveBeenLastCalledWith('find_withdrawal', {
      p_withdrawal_id: input.withdrawalId,
    });
    expectCleanedUp();
  });

  it(
    '退会できていなければ、何も消さずに失敗を返し、理由はログだけに残す',
    { meta: { commonEvidence: ['withdraw-failure', 'find-withdrawal-none'] } },
    async () => {
      answerRpc({ withdraw_current_user: { error: denied } });

      await expect(withdraw(input)).resolves.toEqual(FAILED);

      expect(
        getAppLogger(['app', 'settings']).error,
      ).toHaveBeenCalledExactlyOnceWith(
        ['退会に失敗しました: ', ''],
        new Error('denied'),
      );

      expect(deleteAllAvatars).not.toHaveBeenCalled();
      expect(signOut).not.toHaveBeenCalled();
      expect(redirect).not.toHaveBeenCalled();
    },
  );

  it(
    '中止になるセッションが増えていたら、そのことを返す',
    { meta: { commonEvidence: ['withdraw-sessions-changed'] } },
    async () => {
      answerRpc({
        withdraw_current_user: { error: { code: 'PT409', message: 'changed' } },
      });

      await expect(withdraw(input)).resolves.toEqual({
        success: false,
        error: {
          message: '中止になるセッションが増えました',
          isSessionsChanged: true,
        },
      });
      expect(rpc).toHaveBeenCalledOnce();
      expect(signOut).not.toHaveBeenCalled();
    },
  );

  it(
    '済んだかも確かめられないときは、失敗と答えずに例外にする',
    {
      meta: {
        commonEvidence: ['withdraw-unconfirmed', 'find-withdrawal-failure'],
      },
    },
    async () => {
      answerRpc({
        withdraw_current_user: { error: denied },
        find_withdrawal: { error: { code: '57014', message: 'timeout' } },
      });

      await expect(withdraw(input)).rejects.toThrow('timeout');
      expect(signOut).not.toHaveBeenCalled();
      expect(
        getAppLogger(['app', 'settings']).error,
      ).toHaveBeenCalledExactlyOnceWith(
        ['退会が済んだかを確かめられませんでした: ', ''],
        new Error('timeout'),
      );
    },
  );

  it('画像の削除が一度失敗したら、消し直す', async () => {
    answerRpc({ withdraw_current_user: { data: USER_ID } });
    vi.mocked(deleteAllAvatars).mockResolvedValueOnce(err(new Error('R2')));

    await expect(withdraw(input)).rejects.toThrow('NEXT_REDIRECT');

    expect(vi.mocked(deleteAllAvatars).mock.calls).toEqual([
      [USER_ID],
      [USER_ID],
    ]);
    expect(getAppLogger(['app', 'settings']).error).not.toHaveBeenCalled();
  });

  it('画像の削除やログアウトに失敗しても、退会は成功のまま記録を残す', async () => {
    answerRpc({ withdraw_current_user: { data: USER_ID } });
    vi.mocked(deleteAllAvatars).mockResolvedValue(err(new Error('R2')));
    signOut.mockRejectedValue(new Error('auth'));

    await expect(withdraw(input)).rejects.toThrow('NEXT_REDIRECT');

    expect(deleteAllAvatars).toHaveBeenCalledWith(USER_ID);
    expect(deleteCookie).toHaveBeenCalledWith('discord-login');
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/');
    expect(getAppLogger(['app', 'settings']).error).toHaveBeenCalledTimes(2);
  });

  it('形の違う入力は DB に送らない', async () => {
    await expect(withdraw({ ...input, withdrawalId: 'x' })).resolves.toEqual(
      FAILED,
    );
    await expect(
      withdraw({ ...input, confirmedCancelIds: ['x'] }),
    ).resolves.toEqual(FAILED);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('loadWithdrawalSessions', () => {
  beforeEach(() => vi.clearAllMocks());

  it(
    '読み出しに失敗すると、0件とせずに失敗を返し、理由はログだけに残す',
    {
      meta: {
        commonEvidence: [
          'withdrawal-sessions-action-failure',
          'withdrawal-sessions-rpc-failure',
        ],
      },
    },
    async () => {
      answerRpc({
        get_withdrawal_sessions: {
          error: { code: '57014', message: 'timeout' },
        },
      });

      await expect(loadWithdrawalSessions()).resolves.toEqual({
        success: false,
        error: { message: 'セッションを読み込めませんでした' },
      });
      expect(
        getAppLogger(['app', 'settings']).error,
      ).toHaveBeenCalledExactlyOnceWith(
        ['退会で変わるセッションを取得できませんでした: ', ''],
        new Error('timeout'),
      );
    },
  );
});
