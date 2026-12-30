import { cleanup, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ErrorPage from './error';
import NotificationsPage from './page';

import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { err, ok } from '@/types/result';

const { getUser, listNotifications, maybeSingle } = vi.hoisted(() => ({
  getUser: vi.fn(),
  listNotifications: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
}));
vi.mock('./adapter', () => ({ listNotifications }));

const renderPage = () =>
  renderRoute(
    async () => (
      <NuqsTestingAdapter>{await NotificationsPage()}</NuqsTestingAdapter>
    ),
    ErrorPage,
  );

const expectLoadError = () => {
  expect(screen.getByText('通知を取得できませんでした')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /再試行/ })).toBeInTheDocument();
};

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'auth' } }, error: null });
  maybeSingle.mockResolvedValue({
    data: { user_id: 'viewer', role: 'MEMBER' },
    error: null,
  });
  listNotifications.mockResolvedValue(ok([]));
});

it(
  '未ログインで開くと、一覧の代わりにログインの案内を出し、通知を読み出さない',
  { meta: { criteria: ['notifications.access.guest-page-login-required'] } },
  async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { __isAuthError: true, name: 'AuthSessionMissingError' },
    });

    await renderPage();

    expect(
      screen.getByText('通知を見るにはログインが必要です'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(screen.queryByText(/通知はありません/)).toBeNull();
    expect(listNotifications).not.toHaveBeenCalled();
  },
);

describe('通知の画面を取得できないとき', () => {
  it(
    '一覧の取得に失敗すると、通知がないときの表示の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['notifications.error.list-load-failed'] } },
    async () => {
      listNotifications.mockResolvedValue(err(new Error('db')));

      await renderPage();

      expectLoadError();
      expect(screen.queryByText(/通知はありません/)).toBeNull();
    },
  );

  it(
    '認証または利用者情報の取得に失敗すると、ログインの案内の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['notifications.error.viewer-check-failed'] } },
    async () => {
      getUser.mockResolvedValueOnce({
        data: { user: null },
        error: new Error('認証の障害'),
      });
      await renderPage();
      expectLoadError();
      expect(screen.queryByText(/ログイン/)).toBeNull();
      cleanup();

      maybeSingle.mockResolvedValueOnce({
        data: null,
        error: new Error('DB の障害'),
      });
      await renderPage();
      expectLoadError();
      expect(screen.queryByText(/ログイン/)).toBeNull();
      expect(maybeSingle).toHaveBeenCalledOnce();
      expect(listNotifications).not.toHaveBeenCalled();
    },
  );
});
