import { screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import ErrorPage from './error';
import UserProfilePage from './page';

import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { GET as authCallback } from '@/app/(auth)/auth/callback/route';

import type { Database } from '@/db/types';

/**
 * 認証のコールバックから利用者のページまでをつなげて確かめる。
 * 差し替えるのは認証サーバーと、データベースの応答だけ。
 */

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, delete: () => {} }),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: createClientMock,
  createDbClient: createClientMock,
}));
// クエリは実SDKで組み立て、応答だけを下の fetch で返す
const { createClient: createSupabaseClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const USER_ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';
const RPC_PATH = '/rest/v1/rpc/';

const buildClient = () => {
  const row = {
    user_id: USER_ID,
    user_name: 'tester',
    nickname: 'テストユーザー',
    bio: null,
    image: null,
    created_at: '2026-10-31T15:00:00+00:00',
    lastlogin_at: '2026-11-09T15:00:00+00:00',
  };
  const fetch: typeof globalThis.fetch = async (input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    if (pathname === `${RPC_PATH}record_current_user_login`) {
      row.lastlogin_at = new Date().toISOString();
      return new Response(null, { status: 204 });
    }
    if (pathname.startsWith(RPC_PATH)) return Response.json(row);
    return Response.json(pathname === '/rest/v1/users' ? [row] : []);
  };
  const client = createSupabaseClient<Database>(
    'https://supabase.test',
    'test-key',
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch },
    },
  );
  return {
    auth: {
      exchangeCodeForSession: async () => ({ error: null }),
      getUser: async () => ({
        data: { user: { id: 'auth-1', user_metadata: {} } },
      }),
    },
    rpc: client.rpc.bind(client),
    from: client.from.bind(client),
  };
};

const openProfile = () =>
  renderRoute(
    () => UserProfilePage({ params: Promise.resolve({ id: '%40tester' }) }),
    ErrorPage,
  );

beforeEach(() => {
  createClientMock.mockResolvedValue(buildClient());
  // 日本時間では 12月3日 0:30
  vi.useFakeTimers({ now: new Date('2026-12-02T15:30:00Z'), toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

it(
  'ログインしたあとに利用者のページを開くと、最終ログインにログインした日が出る',
  { meta: { criteria: ['users.profile.last-login-recorded'] } },
  async () => {
    const response = await authCallback(
      new Request('https://app.example/auth/callback?code=code'),
    );
    expect(await response.text()).toContain('"type":"success"');

    await openProfile();

    expect(screen.getByText(/最終ログイン 12月3日/)).toBeInTheDocument();
  },
);
