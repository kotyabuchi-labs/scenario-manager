import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logout } from '../actions';

import { deletePushSubscription } from '@/app/(main)/settings/pushAdapter';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

const PUSH_COOKIE = 'push-subscription';

const { signOut, deleteCookie, redirect, cookieJar } = vi.hoisted(() => ({
  cookieJar: new Map<string, string>(),
  signOut: vi.fn(),
  deleteCookie: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    delete: deleteCookie,
    getAll: () => [...cookieJar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => cookieJar.set(name, value),
  }),
}));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/app/(main)/settings/pushAdapter', () => ({
  deletePushSubscription: vi.fn(),
}));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { signOut } }),
}));

describe('logout', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    cookieJar.clear();
    vi.mocked(getCurrentUserId).mockResolvedValue(ok('user'));
    vi.mocked(deletePushSubscription).mockResolvedValue(ok(undefined));
    signOut.mockResolvedValue({ error: null });
    // 実物の redirect は例外を投げるので、そのあとの処理は動かない
    redirect.mockImplementation(() => {
      throw new Error('NEXT_REDIRECT');
    });
  });

  it('共用の端末に本人の ID を残さないよう、Discord でログインした目印も消す', async () => {
    await expect(logout()).rejects.toThrow('NEXT_REDIRECT');

    expect(signOut).toHaveBeenCalledOnce();
    expect(deleteCookie).toHaveBeenCalledExactlyOnceWith('discord-login');
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/');
  });

  it('画面の描画中で Cookie を書き換えられないとき（/logout を直接開いたとき）も、ログアウトして移る', async () => {
    deleteCookie.mockImplementation(() => {
      throw new Error('Cookies can only be modified in a Server Action');
    });

    await expect(logout()).rejects.toThrow('NEXT_REDIRECT');

    expect(signOut).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/');
  });

  it('ログアウトに失敗したら、目印を残したまま失敗を返し、移らない', async () => {
    signOut.mockResolvedValue({ error: new Error('接続できません') });

    await expect(logout()).resolves.toEqual({
      success: false,
      error: { message: 'ログアウトできませんでした' },
    });

    expect(deleteCookie).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it(
    'ほかの端末はログインしたままにする',
    { meta: { criteria: ['settings.account.logout-this-browser'] } },
    async () => {
      await expect(logout()).rejects.toThrow('NEXT_REDIRECT');

      expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
      expect(deletePushSubscription).not.toHaveBeenCalled();
    },
  );

  it(
    'プッシュ通知をオンにしたブラウザでは、サインアウトの前に届け先を消して忘れる',
    { meta: { criteria: ['settings.push.logout-stops'] } },
    async () => {
      cookieJar.set(PUSH_COOKIE, 'subscription');

      await expect(logout()).rejects.toThrow('NEXT_REDIRECT');

      expect(deletePushSubscription).toHaveBeenCalledExactlyOnceWith(
        'subscription',
      );
      expect(deletePushSubscription).toHaveBeenCalledBefore(signOut);
      expect(cookieJar.get(PUSH_COOKIE)).toBe('');
    },
  );

  it('届け先を消せなければ、ログインしたまま失敗を返す', async () => {
    cookieJar.set(PUSH_COOKIE, 'subscription');
    const failure = {
      success: false,
      error: { message: 'ログアウトできませんでした' },
    };

    vi.mocked(deletePushSubscription).mockResolvedValueOnce(
      err(new Error('接続できません')),
    );
    await expect(logout()).resolves.toEqual(failure);
    vi.mocked(getCurrentUserId).mockResolvedValueOnce(
      err({ reason: 'unavailable', message: '確認できません' }),
    );
    await expect(logout()).resolves.toEqual(failure);

    expect(signOut).not.toHaveBeenCalled();
    expect(cookieJar.get(PUSH_COOKIE)).toBe('subscription');
  });

  it('ログインがもう切れていれば、届け先を消せなくてもログアウトを続ける', async () => {
    cookieJar.set(PUSH_COOKIE, 'subscription');
    vi.mocked(getCurrentUserId).mockResolvedValue(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );

    await expect(logout()).rejects.toThrow('NEXT_REDIRECT');

    expect(deletePushSubscription).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledOnce();
  });
});
