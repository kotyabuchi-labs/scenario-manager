import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import HomePage from './page';

const { getUser, maybeSingle } = vi.hoisted(() => ({
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
}));
const buildClient = () => ({
  auth: { getUser },
  rpc: () => ({ select: () => ({ maybeSingle }) }),
});
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => buildClient(),
  createDbClient: async () => buildClient(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: vi.fn() }) }));

const FAILURE =
  '利用者情報を取得できませんでした。時間をおいて再度お試しください';

const openHome = async () => render(await HomePage());

beforeEach(() => {
  vi.resetAllMocks();
});

it(
  'ログイン状態を確認できないとき、ホームに取得できなかったことと再試行を出す',
  { meta: { criteria: ['auth.error.session-check-failed'] } },
  async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: new Error('fetch failed'),
    });

    await openHome();

    expect(screen.getByText(FAILURE)).toBeVisible();
    expect(screen.queryByText(/ログイン後に利用できます/)).toBeNull();
    expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
  },
);

it(
  'ログインしている人の利用者情報を取得できないとき、ログインの案内ではなく、取得できなかったことと再試行を出す',
  { meta: { criteria: ['home.error.profile-load'] } },
  async () => {
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-1' } },
      error: null,
    });
    maybeSingle.mockResolvedValue({
      data: null,
      error: { message: 'statement timeout' },
    });

    await openHome();

    expect(screen.getByText(FAILURE)).toBeVisible();
    expect(screen.queryByText(/ログイン後に利用できます/)).toBeNull();
    expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
  },
);

it('初回の登録を終えていない人には、取得できなかったとは出さない', async () => {
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } }, error: null });
  maybeSingle.mockResolvedValue({ data: null, error: null });

  await openHome();

  expect(screen.queryByText(FAILURE)).toBeNull();
  expect(screen.getByText('ホームはログイン後に利用できます')).toBeVisible();
});
