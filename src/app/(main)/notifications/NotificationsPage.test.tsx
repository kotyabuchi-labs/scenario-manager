import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ErrorPage from './error';
import NotificationsPage from './page';

import { err, ok } from '@/types/result';

const { getCurrentUserId, listNotifications } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  listNotifications: vi.fn(),
}));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId }));
vi.mock('./adapter', () => ({ listNotifications }));

/** ページが投げたら、Next.js と同じく同じ階層の error.tsx を出す。 */
const renderPage = async () => {
  try {
    render(await NotificationsPage());
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    render(<ErrorPage error={error} retry={() => {}} />);
  }
};

const expectLoadError = () => {
  expect(screen.getByText('通知の取得に失敗しました')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /再試行/ })).toBeInTheDocument();
};

describe('通知の画面を取得できないとき', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('viewer'));
    listNotifications.mockResolvedValue(ok([]));
  });

  it(
    '一覧の取得に失敗すると、通知がないときの表示の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['notifications.error.list-load'] } },
    async () => {
      listNotifications.mockResolvedValue(err(new Error('db')));

      await renderPage();

      expectLoadError();
      expect(screen.queryByText(/通知はありません/)).toBeNull();
    },
  );

  it(
    '利用者を確認できないと、ログインの案内の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['notifications.error.viewer-check'] } },
    async () => {
      getCurrentUserId.mockResolvedValue(
        err({ reason: 'unavailable', message: '理由の文言' }),
      );

      await renderPage();

      expectLoadError();
      expect(screen.queryByText(/ログイン/)).toBeNull();
      expect(listNotifications).not.toHaveBeenCalled();
    },
  );
});
