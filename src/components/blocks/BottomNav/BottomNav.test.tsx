import { composeStories } from '@storybook/react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PropsWithChildren } from 'react';
import type { AuthContextType } from '@/context/auth-context';

const mockPathname = vi.fn(() => '/scenarios');
const mockPush = vi.fn();
const mockUseAuth = vi.fn<() => Partial<AuthContextType>>();

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('@/context', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => mockUseAuth(),
}));

vi.mock('../AuthPrompt', () => ({
  AuthPromptProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuthPrompt: () => vi.fn(),
}));

vi.mock('@/hooks/useDiscordAuth', () => ({
  useDiscordAuth: () => ({ login: vi.fn() }),
}));

vi.mock('../FeedbackModal', () => ({ FeedbackModal: () => null }));

import { quickSearchRows } from '../../../../.storybook/mocks/scenarioQuickSearch';
import * as stories from './BottomNav.stories';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { makeQueryClient } from '@/lib/queryClient';

const { Default } = composeStories(stories);

const QueryWrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={makeQueryClient({ retry: false })}>
    {children}
  </QueryClientProvider>
);

describe('BottomNav', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    mockPathname.mockReturnValue('/scenarios');
    mockPush.mockClear();
    mockUseAuth.mockReturnValue({ isAuthenticated: false, isNewUser: false });
  });

  it(
    '主要な4画面のタブを並べて現在地を示し、未ログイン向けのメニューを開ける',
    {
      meta: {
        criteria: ['scenarios.new.access.guest-entry-hidden-quick-action'],
      },
    },
    async () => {
      const user = userEvent.setup();
      render(<Default />);

      const nav = screen.getByRole('navigation', {
        name: 'モバイルナビゲーション',
      });
      expect(
        within(nav)
          .getAllByRole('link')
          .map((link) => link.getAttribute('aria-label')),
      ).toEqual(['ホーム', 'シナリオ', 'セッション', '募集']);
      expect(
        within(nav)
          .getAllByRole('link')
          .map((link) => link.getAttribute('href')),
      ).toEqual(['/home', '/scenarios', '/sessions', '/recruitments']);
      expect(
        within(nav).getByRole('link', { name: 'シナリオ' }),
      ).toHaveAttribute('aria-current', 'page');

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));
      const actions = screen.getByRole('region', { name: 'クイック操作' });
      expect(within(actions).getAllByRole('button')).toHaveLength(5);
      expect(
        within(actions).getByRole('button', { name: 'ログイン' }),
      ).toBeInTheDocument();
      expect(actions).not.toHaveTextContent('シナリオ登録');
    },
  );

  it(
    'ログイン中に「シナリオ登録」を押すと、クイック操作を閉じて登録の画面へ移る',
    { meta: { criteria: ['scenarios.new.entry.quick-action-to-form'] } },
    async () => {
      mockUseAuth.mockReturnValue({ isAuthenticated: true });
      const user = userEvent.setup();
      render(<Default />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));
      await user.click(screen.getByRole('button', { name: 'シナリオ登録' }));

      expect(mockPush.mock.calls).toEqual([['/scenarios/new']]);
      expect(
        screen.queryByRole('region', { name: 'クイック操作' }),
      ).not.toBeInTheDocument();
    },
  );

  it('ログイン中もマイページは下のナビに置かない（ヘッダーのアバターから開く）', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: {
        userId: 'my-id',
        userName: 'haruka',
        discordId: 'd_1',
        nickname: 'はるか',
        avatar: null,
        role: 'MEMBER',
      },
    });
    render(<Default />);

    const nav = screen.getByRole('navigation', {
      name: 'モバイルナビゲーション',
    });
    expect(within(nav).getAllByRole('link')).toHaveLength(4);
    expect(within(nav).queryByRole('link', { name: 'マイページ' })).toBeNull();
  });

  it('Escapeでメニューを閉じ、再び開閉ボタンを操作できる', async () => {
    const user = userEvent.setup();
    render(<Default />);

    await user.click(screen.getByRole('button', { name: 'メニューを開く' }));
    await user.keyboard('{Escape}');

    expect(
      screen.queryByRole('region', { name: 'クイック操作' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'メニューを開く' }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('下スクロールで選んでいるタブだけに縮み、メニューを開くか上に戻ると元の形に戻る', async () => {
    const user = userEvent.setup();
    const originalY = window.scrollY;
    const scroll = (scrollY: number) =>
      fireEvent.scroll(window, { target: { scrollY } });

    try {
      render(<Default />);
      const wrapper = screen.getByRole('navigation', {
        name: 'モバイルナビゲーション',
      }).parentElement;
      expect(wrapper).toHaveAttribute('data-bottom-nav-collapsed', 'false');

      scroll(180);
      expect(wrapper).toHaveAttribute('data-bottom-nav-collapsed', 'true');
      // 選んでいないタブは読み上げとフォーカスの対象から外れ、現在地のタブだけが残る
      expect(
        screen
          .getAllByRole('link')
          .map((link) => link.getAttribute('aria-label')),
      ).toEqual(['シナリオ（メニューを広げる）']);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));
      expect(wrapper).toHaveAttribute('data-bottom-nav-collapsed', 'false');
      await user.keyboard('{Escape}');
      expect(wrapper).toHaveAttribute('data-bottom-nav-collapsed', 'true');

      scroll(60);
      expect(wrapper).toHaveAttribute('data-bottom-nav-collapsed', 'false');
    } finally {
      scroll(originalY);
    }
  });

  it('縮んだタブを押すと移動せずに元の形に戻り、フォーカスはそのタブに残る', async () => {
    const user = userEvent.setup();
    const originalY = window.scrollY;
    const scroll = (scrollY: number) =>
      fireEvent.scroll(window, { target: { scrollY } });

    try {
      render(<Default />);
      scroll(180);

      const tab = screen.getByRole('link', {
        name: 'シナリオ（メニューを広げる）',
      });
      await user.click(tab);

      // 同じリンクのまま元の形に戻るので、フォーカスもそのタブに残る
      expect(tab).toHaveAccessibleName('シナリオ');
      expect(tab).toHaveFocus();
      expect(screen.getAllByRole('link')).toHaveLength(4);
    } finally {
      scroll(originalY);
    }
  });

  it(
    '「シナリオ検索」を押すと、画面を移らずにクイック検索が開き、閉じるとメニューのボタンにフォーカスが戻る',
    {
      meta: {
        criteria: [
          'scenarios.quick-search.open.menu#mobile',
          'scenarios.quick-search.a11y.return-focus',
        ],
      },
    },
    async () => {
      mockVisibleClientRects();
      const user = userEvent.setup();
      render(<Default />, { wrapper: QueryWrapper });
      const toggle = screen.getByRole('button', { name: 'メニューを開く' });

      await user.click(toggle);
      await user.click(screen.getByRole('button', { name: 'シナリオ検索' }));

      expect(
        await screen.findByRole('dialog', { name: 'シナリオを検索' }),
      ).toBeVisible();
      expect(
        screen.queryByRole('region', { name: 'クイック操作' }),
      ).not.toBeInTheDocument();
      await waitFor(() =>
        expect(
          screen.getByRole('combobox', { name: 'シナリオ名' }),
        ).toHaveFocus(),
      );

      await user.keyboard('{Escape}');
      await waitFor(() => expect(toggle).toHaveFocus());
      expect(mockPush).not.toHaveBeenCalled();
    },
  );

  it(
    '未ログインでも、ログインを求められずにクイック検索で見つかる',
    { meta: { criteria: ['scenarios.quick-search.access.guest'] } },
    async () => {
      vi.stubGlobal('fetch', async () =>
        Response.json({
          scenarios: quickSearchRows.slice(0, 1),
          totalCount: 1,
        }),
      );
      const user = userEvent.setup();
      render(<Default />, { wrapper: QueryWrapper });
      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));
      await user.click(screen.getByRole('button', { name: 'シナリオ検索' }));
      await user.type(
        await screen.findByRole('combobox', { name: 'シナリオ名' }),
        '深海',
      );

      expect(
        await screen.findByRole('option', { name: /深海より還る声/ }),
      ).toBeVisible();
      expect(
        screen.queryByText('ログインが必要です', { exact: false }),
      ).toBeNull();
    },
  );
});
