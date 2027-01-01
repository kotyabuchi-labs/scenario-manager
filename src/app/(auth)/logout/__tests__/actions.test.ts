import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logout } from '../actions';

const { signOut, deleteCookie, redirect } = vi.hoisted(() => ({
  signOut: vi.fn(),
  deleteCookie: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ delete: deleteCookie }),
}));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { signOut } }),
}));

describe('logout', () => {
  beforeEach(() => {
    vi.resetAllMocks();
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
});
