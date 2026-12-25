import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateSession } from '../middleware';

type CookieMethods = {
  setAll: (cookies: { name: string; value: string; options: object }[]) => void;
};
const { getUser } = vi.hoisted(() => ({
  getUser: vi.fn<(cookies: CookieMethods) => Promise<unknown>>(),
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: (
    _url: string,
    _key: string,
    { cookies }: { cookies: CookieMethods },
  ) => ({ auth: { getUser: () => getUser(cookies) } }),
}));

const open = (path: string) =>
  updateSession(new NextRequest(`http://localhost:3000${path}`));

describe('updateSession', () => {
  beforeEach(() => {
    getUser.mockReset();
  });

  it(
    '未ログインの人がホームを開くと、ランディングへ移す',
    { meta: { criteria: ['auth.login.home-guest'] } },
    async () => {
      getUser.mockResolvedValue({ data: { user: null } });

      const response = await open('/home');

      expect(response.headers.get('location')).toBe('http://localhost:3000/');
    },
  );

  it('ログイン中の人のホームと、未ログインの人のほかの画面は、移さずにそのまま開く', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    expect((await open('/home')).headers.get('location')).toBeNull();

    getUser.mockResolvedValue({ data: { user: null } });
    expect((await open('/scenarios')).headers.get('location')).toBeNull();
  });

  it(
    'ログイン状態を確認できないときは、ホームからランディングへ移さない',
    { meta: { criteria: ['auth.error.session-check-failed'] } },
    async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('fetch failed'),
      });

      expect((await open('/home')).headers.get('location')).toBeNull();
    },
  );

  describe('ログインが切れていて、Cookie を消すとき', () => {
    const request = (headers: Record<string, string>) =>
      updateSession(
        new NextRequest('http://localhost:3000/home', {
          headers: { cookie: 'sb-auth-token=expired', ...headers },
        }),
      );
    beforeEach(() => {
      getUser.mockImplementation(async ({ setAll }) => {
        setAll([{ name: 'sb-auth-token', value: '', options: { maxAge: 0 } }]);
        return { data: { user: null } };
      });
    });

    it('開いている画面での操作の応答では Cookie を変えず、画面も移さない。操作には未ログインとして伝える', async () => {
      const response = await request({ 'next-action': 'action-id' });

      // 応答で Cookie を変えると、Next が画面を描き直して入力中のフォームが消える
      expect(response.headers.get('set-cookie')).toBeNull();
      expect(response.headers.get('location')).toBeNull();
      expect(response.headers.get('x-middleware-request-cookie')).not.toContain(
        'expired',
      );
    });

    it('画面を開いたときは、ランディングへ移す', async () => {
      const response = await request({});
      expect(response.headers.get('location')).toBe('http://localhost:3000/');
    });
  });

  it('ログインが切れて画面を開いたときは、ブラウザーの Cookie を消す', async () => {
    getUser.mockImplementation(async ({ setAll }) => {
      setAll([{ name: 'sb-auth-token', value: '', options: { maxAge: 0 } }]);
      return { data: { user: null } };
    });
    const response = await open('/sessions/new');
    expect(response.headers.get('set-cookie')).toContain('sb-auth-token=;');
  });
});
