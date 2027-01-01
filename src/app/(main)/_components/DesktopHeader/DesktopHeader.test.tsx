import { Component } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DesktopHeader } from './DesktopHeader';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { logout } from '@/app/(auth)/logout/actions';
import { checkRateLimitAction } from '@/components/blocks/FeedbackModal/actions';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { LEAVE_REQUEST, LeaveRequest } from '@/lib/leaveGuard';
import { err, ok } from '@/types/result';

import type { AuthContextType } from '@/context/auth-context';

const mockPathname = vi.fn(() => '/scenarios');
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => mockPathname(),
}));

/** 画面を移す合図を、Next.js の代わりに受け取る。 */
class SignalBoundary extends Component<
  React.PropsWithChildren<{ onSignal: (signal: unknown) => void }>,
  { isCaught: boolean }
> {
  override state = { isCaught: false };
  static getDerivedStateFromError = () => ({ isCaught: true });
  override componentDidCatch(signal: unknown) {
    this.props.onSignal(signal);
  }
  override render() {
    return this.state.isCaught ? null : this.props.children;
  }
}

const loggedOutAuth: AuthContextType = {
  user: null,
  signupAccount: null,
  isLoading: false,
  isAuthenticated: false,
  isNewUser: false,
  isUnavailable: false,
  setUser: vi.fn(),
  clearUser: vi.fn(),
};

const loggedInAuth: AuthContextType = {
  ...loggedOutAuth,
  user: {
    userId: 'u_1',
    userName: 'haruka',
    discordId: 'd_1',
    nickname: 'はるか',
    avatar: null,
    role: 'MEMBER',
  },
  isAuthenticated: true,
};

const mockUseAuth = vi.fn<() => AuthContextType>(() => loggedOutAuth);
vi.mock('@/context', () => ({
  useAuth: () => mockUseAuth(),
}));

const openAuthPrompt = vi.fn();
vi.mock('@/components/blocks/AuthPrompt', () => ({
  useAuthPrompt: () => openAuthPrompt,
}));

vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('@/components/blocks/FeedbackModal/actions', () => ({
  checkRateLimitAction: vi.fn(),
  createFeedbackAction: vi.fn(),
  updateFeedbackAction: vi.fn(),
}));

const PRIMARY_ACTION_NAME =
  /^(セッションを作成|シナリオを登録|セッションを募集|フィードバックを送る)$/;

// ログイン中はベルが通知の要約を読むので、QueryClient でくるむ
const renderHeader = (ui: React.ReactElement) =>
  render(ui, {
    wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
  });

describe('DesktopHeader', () => {
  beforeEach(() => {
    mockPathname.mockReturnValue('/scenarios');
    mockUseAuth.mockReturnValue(loggedOutAuth);
    openAuthPrompt.mockClear();
    vi.mocked(checkRateLimitAction).mockResolvedValue(
      ok({ isLimited: false, remaining: 10 }),
    );
  });

  it('header 要素に現在のセクション名を出す', () => {
    mockPathname.mockReturnValue('/scenarios/01HKEEPER00000000000000001');
    renderHeader(<DesktopHeader />);
    const banner = screen.getByRole('banner');
    expect(within(banner).getByText('シナリオ')).toBeVisible();
  });

  it.each([
    ['/home', 'ホーム'],
    ['/scenarios/new', 'シナリオ'],
    ['/sessions/new', 'セッション'],
    ['/recruitments', '募集'],
    ['/feedback', 'フィードバック'],
    ['/feedback/example', 'フィードバック'],
    ['/users/@taro', 'ユーザー'],
    ['/about', 'サービスについて'],
    ['/privacy', 'プライバシーポリシー'],
    ['/terms', '利用規約'],
    ['/profile', 'プロフィール設定'],
    ['/settings', 'アプリ設定'],
    ['/settings/channel-templates', 'アプリ設定'],
    ['/sessions/example/schedule/availability', 'セッション'],
    ['/sessions/example/schedule/confirm', 'セッション'],
  ])('%s の区分名に %s を表示する', (pathname, label) => {
    mockPathname.mockReturnValue(pathname);
    renderHeader(<DesktopHeader />);
    expect(within(screen.getByRole('banner')).getByText(label)).toBeVisible();
  });

  it.each([
    ['/sessions', 'セッションを作成'],
    ['/sessions/example', 'セッションを作成'],
    ['/sessions/history/example', 'セッションを作成'],
    ['/recruitments', 'セッションを募集'],
    ['/recruitments/example', 'セッションを募集'],
  ])('%s では %s から作成フォームを開ける', (pathname, name) => {
    mockPathname.mockReturnValue(pathname);
    mockUseAuth.mockReturnValue(loggedInAuth);
    renderHeader(<DesktopHeader />);
    expect(screen.getByRole('link', { name })).toHaveAttribute(
      'href',
      '/sessions/new',
    );
  });

  it(
    'ログイン中のシナリオの一覧と詳細には「シナリオを登録」を出し、登録の画面へ移れる',
    { meta: { criteria: ['scenarios.new.entry.header-to-form'] } },
    () => {
      mockUseAuth.mockReturnValue(loggedInAuth);
      for (const pathname of ['/scenarios', '/scenarios/example']) {
        mockPathname.mockReturnValue(pathname);
        const { unmount } = renderHeader(<DesktopHeader />);
        expect(
          screen.getByRole('link', { name: 'シナリオを登録' }),
        ).toHaveAttribute('href', '/scenarios/new');
        unmount();
      }
    },
  );

  it(
    '登録の画面では「シナリオを登録」を出さない',
    { meta: { criteria: ['scenarios.new.entry.header-hidden-on-new'] } },
    () => {
      mockUseAuth.mockReturnValue(loggedInAuth);
      mockPathname.mockReturnValue('/scenarios/new');
      renderHeader(<DesktopHeader />);
      expect(screen.getByRole('banner')).toBeVisible();
      expect(screen.queryByText('シナリオを登録')).toBeNull();
    },
  );

  it(
    '編集の画面では「シナリオを登録」を出さない',
    { meta: { criteria: ['scenarios.edit.entry.header-hidden'] } },
    () => {
      mockUseAuth.mockReturnValue(loggedInAuth);
      mockPathname.mockReturnValue('/scenarios/example/edit');
      renderHeader(<DesktopHeader />);
      expect(screen.getByRole('banner')).toBeVisible();
      expect(screen.queryByText('シナリオを登録')).toBeNull();
    },
  );

  it.each([
    '/feedback',
    '/feedback/example',
  ])('%s では投稿モーダルを開ける', async (pathname) => {
    mockPathname.mockReturnValue(pathname);
    mockUseAuth.mockReturnValue(loggedInAuth);
    const user = userEvent.setup();
    renderHeader(<DesktopHeader />);
    await user.click(
      screen.getByRole('button', { name: 'フィードバックを送る' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'フィードバックを送る' }),
    ).toBeVisible();
  });

  it.each([
    '/sessions/new',
    '/sessions/example/applications',
    '/sessions/example/schedule/availability',
    '/sessions/example/schedule/confirm',
    '/sessions-archive',
  ])('%s では区分の主な操作を表示しない', (pathname) => {
    mockPathname.mockReturnValue(pathname);
    mockUseAuth.mockReturnValue(loggedInAuth);
    renderHeader(<DesktopHeader />);
    expect(
      screen.queryByRole('link', { name: PRIMARY_ACTION_NAME }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: PRIMARY_ACTION_NAME }),
    ).toBeNull();
  });

  describe('未ログイン時', () => {
    it.each([
      '/sessions',
      '/sessions/example',
      '/recruitments',
      '/recruitments/example',
      '/feedback',
      '/feedback/example',
    ])('%s では区分の主な操作を表示しない', (pathname) => {
      mockPathname.mockReturnValue(pathname);
      renderHeader(<DesktopHeader />);
      expect(
        screen.queryByRole('link', { name: PRIMARY_ACTION_NAME }),
      ).toBeNull();
      expect(
        screen.queryByRole('button', { name: PRIMARY_ACTION_NAME }),
      ).toBeNull();
    });

    it(
      'シナリオの一覧と詳細に「シナリオを登録」を出さない',
      {
        meta: { criteria: ['scenarios.new.access.guest-entry-hidden-header'] },
      },
      () => {
        for (const pathname of ['/scenarios', '/scenarios/example']) {
          mockPathname.mockReturnValue(pathname);
          const { unmount } = renderHeader(<DesktopHeader />);
          expect(
            screen.getByRole('button', { name: 'ログイン' }),
          ).toBeVisible();
          expect(screen.queryByText('シナリオを登録')).toBeNull();
          unmount();
        }
      },
    );

    it('ログインボタンを出し、押すとログインの案内を開く', async () => {
      const user = userEvent.setup();
      renderHeader(<DesktopHeader />);
      await user.click(screen.getByRole('button', { name: 'ログイン' }));
      expect(openAuthPrompt).toHaveBeenCalledExactlyOnceWith({});
      expect(
        screen.queryByRole('button', { name: /ユーザーメニュー/ }),
      ).not.toBeInTheDocument();
    });

    it(
      '通知のボタンを出さない',
      { meta: { criteria: ['notifications.access.guest-no-bell'] } },
      () => {
        renderHeader(<DesktopHeader />);
        expect(
          screen.queryByRole('button', { name: /^通知/ }),
        ).not.toBeInTheDocument();
      },
    );
  });

  describe('ログイン時', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue(loggedInAuth);
    });

    it('通知のボタンを出す', () => {
      renderHeader(<DesktopHeader />);
      expect(screen.getByRole('button', { name: /^通知/ })).toBeInTheDocument();
    });

    it('ログインボタンの代わりにユーザーメニューのアバターを出す', () => {
      renderHeader(<DesktopHeader />);
      expect(
        screen.getByRole('button', { name: 'ユーザーメニュー: はるか' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'ログイン' }),
      ).not.toBeInTheDocument();
    });

    it(
      'アバターを押すとプロフィール設定・アプリ設定・ログアウトのメニューが開く',
      { meta: { criteria: ['settings.entry.menus#avatar-menu'] } },
      async () => {
        const user = userEvent.setup();
        renderHeader(<DesktopHeader />);
        await user.click(
          screen.getByRole('button', { name: 'ユーザーメニュー: はるか' }),
        );
        expect(
          await screen.findByRole('menuitem', { name: 'プロフィール設定' }),
        ).toHaveAttribute('href', '/profile');
        expect(
          screen.getByRole('menuitem', { name: 'アプリ設定' }),
        ).toHaveAttribute('href', '/settings');
        expect(
          screen.getByRole('menuitem', { name: 'ログアウト' }),
        ).toBeInTheDocument();
      },
    );

    it('ログアウトを選ぶとログアウト処理を呼ぶ', async () => {
      vi.mocked(logout).mockResolvedValue(ok(undefined));
      const user = userEvent.setup();
      renderHeader(<DesktopHeader />);
      await user.click(
        screen.getByRole('button', { name: 'ユーザーメニュー: はるか' }),
      );
      await user.click(
        await screen.findByRole('menuitem', { name: 'ログアウト' }),
      );
      expect(logout).toHaveBeenCalledTimes(1);
    });

    const LOGOUT_FAILED = 'ログアウトできませんでした';
    const selectLogout = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(
        screen.getByRole('button', { name: 'ユーザーメニュー: はるか' }),
      );
      await user.click(
        await screen.findByRole('menuitem', { name: 'ログアウト' }),
      );
    };

    it(
      'ログアウトに失敗すると、内部の事情を出さずに読み上げられる文で知らせる',
      {
        meta: {
          commonEvidence: [
            'header-logout-failure-announced',
            'header-logout-failure-message',
          ],
        },
      },
      async () => {
        for (const fail of [
          () => {
            vi.mocked(logout).mockResolvedValue(
              err({ message: LOGOUT_FAILED }),
            );
            return LOGOUT_FAILED;
          },
          () => {
            vi.mocked(logout).mockRejectedValue(
              new Error('TypeError: Failed to fetch'),
            );
            return 'サーバーに接続できず、ログアウトできたか確認できませんでした';
          },
        ]) {
          const notice = fail();
          const user = userEvent.setup();
          const { unmount } = renderHeader(
            <JotaiProvider>
              <DesktopHeader />
              <SystemMessage />
            </JotaiProvider>,
          );
          await selectLogout(user);

          const message = await screen.findByText(notice);
          expect(message.closest('[aria-live="polite"]')).not.toBeNull();
          expect(screen.queryByText(/Failed to fetch/)).toBeNull();
          unmount();
        }
      },
    );

    it(
      '応答が途切れても、送り直してログアウトできれば、失敗を知らせずにトップへ移る',
      { meta: { criteria: ['settings.account.logout-answer-lost'] } },
      async () => {
        const signal = Object.assign(new Error('NEXT_REDIRECT'), {
          digest: 'NEXT_REDIRECT;replace;/;303;',
        });
        vi.mocked(logout)
          .mockReset()
          .mockRejectedValueOnce(new Error('TypeError: Failed to fetch'))
          .mockRejectedValueOnce(signal);
        const onSignal = vi.fn();
        const user = userEvent.setup();
        renderHeader(
          <JotaiProvider>
            <SignalBoundary onSignal={onSignal}>
              <DesktopHeader />
            </SignalBoundary>
            <SystemMessage />
          </JotaiProvider>,
        );
        await selectLogout(user);

        // 画面を移す合図は、Next.js が受け取れるように投げ直される
        await waitFor(() => expect(onSignal).toHaveBeenCalledWith(signal));
        expect(logout).toHaveBeenCalledTimes(2);
        expect(screen.queryByText(/ログアウトでき/)).toBeNull();
      },
    );

    it(
      '応答が返るまで、もう一度ログアウトを選べない',
      { meta: { commonEvidence: ['header-logout-pending'] } },
      async () => {
        const response =
          Promise.withResolvers<Awaited<ReturnType<typeof logout>>>();
        vi.mocked(logout).mockReset().mockReturnValue(response.promise);
        const user = userEvent.setup({ pointerEventsCheck: 0 });
        renderHeader(<DesktopHeader />);

        await selectLogout(user);
        await selectLogout(user);

        expect(
          screen.getByRole('menuitem', { name: 'ログアウト' }),
        ).toHaveAttribute('aria-disabled', 'true');
        expect(logout).toHaveBeenCalledOnce();
        response.resolve(ok(undefined));
      },
    );

    it('保存していない変更で止められたログアウトは、確認のあとで行う', async () => {
      vi.mocked(logout).mockClear();
      vi.mocked(logout).mockResolvedValue(ok(undefined));
      const stopped = vi.fn((event: Event) => event.preventDefault());
      document.addEventListener(LEAVE_REQUEST, stopped, { once: true });
      const user = userEvent.setup();
      renderHeader(<DesktopHeader />);
      await user.click(
        screen.getByRole('button', { name: 'ユーザーメニュー: はるか' }),
      );
      await user.click(
        await screen.findByRole('menuitem', { name: 'ログアウト' }),
      );
      expect(logout).not.toHaveBeenCalled();

      const request = stopped.mock.calls[0]?.[0];
      if (!(request instanceof LeaveRequest))
        throw new Error('離れる合図が届いていません');
      act(() => request.leave());
      expect(logout).toHaveBeenCalledOnce();
    });
  });
});
