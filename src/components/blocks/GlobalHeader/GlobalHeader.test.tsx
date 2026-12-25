import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GlobalHeader } from './index';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';

import type { AuthContextType } from '@/context/auth-context';

// Next.js navigation hooks をモック
const mockPathname = vi.fn(() => '/scenarios');
const mockRouter = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname(),
  useRouter: () => mockRouter,
}));

// useAuth をモック（デフォルト: 未ログイン状態）
const mockUseAuth = vi.fn<() => AuthContextType>(() => ({
  user: null,
  discordMeta: null,
  isLoading: false,
  isAuthenticated: false,
  isNewUser: false,
  isUnavailable: false,
  setUser: vi.fn(),
  clearUser: vi.fn(),
}));

vi.mock('@/context', () => ({
  useAuth: () => mockUseAuth(),
}));

// useDiscordAuth をモック
vi.mock('@/hooks/useDiscordAuth', () => ({
  useDiscordAuth: () => ({
    login: vi.fn(),
  }),
}));

// ScenarioRegisterDialog をモック（Portalを使うため）
vi.mock('@/components/blocks/ScenarioRegisterDialog', () => ({
  ScenarioRegisterDialog: ({ children }: { children: React.ReactNode }) =>
    children,
}));

// ログイン中はベルが通知の要約を読むので、QueryClient でくるむ。unreadCount を渡すと取得済みの値を入れる
const renderHeader = (unreadCount?: number) => {
  const queryClient = createTestQueryClient();
  if (unreadCount !== undefined)
    queryClient.setQueryData(notificationKeys.summary, {
      unreadCount,
      latest: [],
    });
  return render(<GlobalHeader />, {
    wrapper: createQueryTestWrapper({ queryClient }),
  });
};

const loggedIn: AuthContextType = {
  user: {
    userId: 'test-user',
    discordId: 'discord-123',
    nickname: 'Test',
    avatar: null,
    role: 'MEMBER',
  },
  discordMeta: null,
  isLoading: false,
  isAuthenticated: true,
  isNewUser: false,
  isUnavailable: false,
  setUser: vi.fn(),
  clearUser: vi.fn(),
};

describe('GlobalHeader', () => {
  describe('通知', () => {
    // ログイン状態のモックを後のテストに持ち越さない
    afterEach(() => {
      mockUseAuth.mockReturnValue({
        ...loggedIn,
        user: null,
        isAuthenticated: false,
      });
    });

    it('ログイン中は通知の画面へのリンクを出し、未読の件数をバッジと名前で伝える', () => {
      mockUseAuth.mockReturnValue(loggedIn);
      renderHeader(3);
      const bell = screen.getByRole('link', { name: '通知（未読 3件）' });
      expect(bell).toHaveAttribute('href', '/notifications');
      expect(within(bell).getByText('3')).toBeInTheDocument();
    });

    it('未読が0件だとバッジを出さず、名前は「通知」になる', () => {
      mockUseAuth.mockReturnValue(loggedIn);
      renderHeader(0);
      const bell = screen.getByRole('link', { name: '通知' });
      expect(bell.querySelector('[data-part="badge"]')).toBeNull();
    });

    it(
      '未ログインでは通知のリンクを出さない',
      { meta: { criteria: ['notifications.access.guest-no-bell'] } },
      () => {
        renderHeader();
        expect(screen.queryByRole('link', { name: /^通知/ })).toBeNull();
      },
    );
  });

  describe('レンダリング', () => {
    it('ロゴが表示される', () => {
      renderHeader();
      expect(screen.getByText('シナプレ管理くん')).toBeInTheDocument();
    });

    it('ナビゲーションリンクが表示される', () => {
      renderHeader();
      expect(screen.getByRole('link', { name: 'ホーム' })).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'シナリオ' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'セッション' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'スケジュール' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'ユーザー' })).toBeNull();
    });

    it('ロゴがホームへのリンクになっている', () => {
      renderHeader();
      const logoLink = screen.getByRole('link', { name: /シナプレ管理くん/i });
      expect(logoLink).toHaveAttribute('href', '/home');
    });
  });

  describe('未ログイン時', () => {
    it('ログインボタンが表示される', () => {
      renderHeader();
      expect(
        screen.getByRole('button', { name: /ログイン/i }),
      ).toBeInTheDocument();
    });
  });

  describe('ナビゲーション', () => {
    it('各リンクが正しいhrefを持つ', () => {
      renderHeader();
      expect(screen.getByRole('link', { name: 'ホーム' })).toHaveAttribute(
        'href',
        '/home',
      );
      expect(screen.getByRole('link', { name: 'シナリオ' })).toHaveAttribute(
        'href',
        '/scenarios',
      );
      expect(screen.getByRole('link', { name: 'セッション' })).toHaveAttribute(
        'href',
        '/sessions',
      );
    });
  });

  describe('セッション作成ボタン', () => {
    it.each([
      ['/sessions', 1],
      ['/sessions/new', 0],
      ['/scenarios', 0],
    ])('%s では作成リンクを %i 個出す', (pathname, count) => {
      mockPathname.mockReturnValue(pathname);
      mockUseAuth.mockReturnValue({
        user: {
          userId: 'test-user',
          discordId: 'discord-123',
          nickname: 'Test',
          avatar: null,
          role: 'MEMBER',
        },
        discordMeta: null,
        isLoading: false,
        isAuthenticated: true,
        isNewUser: false,
        isUnavailable: false,
        setUser: vi.fn(),
        clearUser: vi.fn(),
      });
      renderHeader();
      const links = screen.queryAllByRole('link', { name: 'セッションを作成' });
      expect(links).toHaveLength(count);
      for (const link of links) {
        expect(link).toHaveAttribute('href', '/sessions/new');
      }
    });
  });

  describe('シナリオ登録ボタン', () => {
    it(
      '未ログインでは、シナリオの一覧と詳細に登録ボタンを出さない',
      {
        meta: { criteria: ['scenarios.new.access.guest-entry-hidden-header'] },
      },
      () => {
        mockUseAuth.mockReturnValue({
          ...loggedIn,
          user: null,
          isAuthenticated: false,
        });
        for (const pathname of ['/scenarios', '/scenarios/example']) {
          mockPathname.mockReturnValue(pathname);
          const { unmount } = renderHeader();
          expect(
            screen.getByRole('button', { name: 'ログイン' }),
          ).toBeVisible();
          expect(screen.queryByText('シナリオを登録')).toBeNull();
          unmount();
        }
      },
    );

    it('シナリオ画面で登録ボタンが表示される', () => {
      mockPathname.mockReturnValue('/scenarios');
      mockUseAuth.mockReturnValue({
        user: {
          userId: 'test-user',
          discordId: 'discord-123',
          nickname: 'Test',
          avatar: null,
          role: 'MEMBER',
        },
        discordMeta: null,
        isLoading: false,
        isAuthenticated: true,
        isNewUser: false,
        isUnavailable: false,
        setUser: vi.fn(),
        clearUser: vi.fn(),
      });
      renderHeader();
      expect(
        screen.getByRole('button', { name: /シナリオを登録/i }),
      ).toBeInTheDocument();
    });

    it('シナリオ登録ボタンがダイアログトリガーとして機能する', () => {
      mockPathname.mockReturnValue('/scenarios');
      mockUseAuth.mockReturnValue({
        user: {
          userId: 'test-user',
          discordId: 'discord-123',
          nickname: 'Test',
          avatar: null,
          role: 'MEMBER',
        },
        discordMeta: null,
        isLoading: false,
        isAuthenticated: true,
        isNewUser: false,
        isUnavailable: false,
        setUser: vi.fn(),
        clearUser: vi.fn(),
      });
      renderHeader();
      const registerButton = screen.getByRole('button', {
        name: /シナリオを登録/i,
      });
      expect(registerButton).toBeInTheDocument();
    });
  });

  describe('アクセシビリティ', () => {
    it('header要素が使用されている', () => {
      renderHeader();
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });

    it('nav要素が使用されている', () => {
      renderHeader();
      expect(screen.getByRole('navigation')).toBeInTheDocument();
    });
  });

  describe('各ページでのアクティブ状態', () => {
    it('ホーム画面でレンダリングできる', () => {
      mockPathname.mockReturnValue('/home');
      renderHeader();
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });

    it('セッション画面でレンダリングできる', () => {
      mockPathname.mockReturnValue('/sessions');
      renderHeader();
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });

    it('ユーザー詳細でレンダリングできる', () => {
      mockPathname.mockReturnValue('/users/another-user');
      renderHeader();
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });
  });

  describe('マイページ', () => {
    it.each([
      ['/scenarios', undefined],
      ['/users/%E3%81%AF%E3%82%8B%E3%81%8B', 'page'],
    ])('%s ではアバターを本人のマイページへのリンクにする（aria-current=%s）', (pathname, current) => {
      mockPathname.mockReturnValue(pathname);
      mockUseAuth.mockReturnValue({
        user: {
          userId: 'はるか',
          discordId: 'discord-123',
          nickname: 'はるか',
          avatar: null,
          role: 'MEMBER',
        },
        discordMeta: null,
        isLoading: false,
        isAuthenticated: true,
        isNewUser: false,
        isUnavailable: false,
        setUser: vi.fn(),
        clearUser: vi.fn(),
      });
      renderHeader();

      const myPage = screen.getByRole('link', { name: 'マイページ' });
      expect(myPage).toHaveAttribute(
        'href',
        '/users/%E3%81%AF%E3%82%8B%E3%81%8B',
      );
      if (current === undefined) {
        expect(myPage).not.toHaveAttribute('aria-current');
      } else {
        expect(myPage).toHaveAttribute('aria-current', current);
      }
    });
  });
});
