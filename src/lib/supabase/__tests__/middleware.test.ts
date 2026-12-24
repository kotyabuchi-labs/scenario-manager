import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateSession } from '../middleware';

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser } }),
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
});
