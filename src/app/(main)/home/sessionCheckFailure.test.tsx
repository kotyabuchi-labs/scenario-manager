import { screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import HomeError from './error';
import HomePage from './page';

import { renderRoute } from '@/__tests__/helpers/renderRoute';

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
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: vi.fn() }) }));

const FAILURE = '利用者を確認できませんでした。時間をおいて再度お試しください';

const openHome = () => renderRoute(HomePage, HomeError);

beforeEach(() => {
  vi.resetAllMocks();
});

it(
  'ログイン状態を確認できないとき、ホームに確認できなかったことと再試行を出す',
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
  'ログインしていても利用者情報を取得できなければ、同じ案内と再試行だけを出す',
  {
    meta: {
      criteria: ['home.error.profile-load'],
      commonEvidence: ['home-viewer-unavailable'],
    },
  },
  async () => {
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-1' } },
      error: null,
    });
    maybeSingle.mockResolvedValue({
      data: null,
      error: { message: 'relation "users" is locked' },
    });

    await openHome();

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(FAILURE);
    expect(within(alert).getByRole('button', { name: '再試行' })).toBeVisible();
    // 生のエラー文も、予定が無いとき・未ログインのときの表示も出ない
    expect(document.body.textContent).toBe(`ホーム${FAILURE}再試行`);
  },
);

it('初回の登録を終えていない人には、確認できなかったとは出さない', async () => {
  getUser.mockResolvedValue({ data: { user: { id: 'auth-1' } }, error: null });
  maybeSingle.mockResolvedValue({ data: null, error: null });

  await openHome();

  expect(screen.queryByText(FAILURE)).toBeNull();
  expect(screen.getByText('ホームはログイン後に利用できます')).toBeVisible();
});
