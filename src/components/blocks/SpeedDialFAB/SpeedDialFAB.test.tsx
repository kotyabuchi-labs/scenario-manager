import { composeStories } from '@storybook/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPush = vi.fn();

// SpeedDialFABが依存するモジュールをモック
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock('@/hooks/useDiscordAuth', () => ({
  useDiscordAuth: () => ({
    login: vi.fn(),
  }),
}));

vi.mock('@/lib/supabase/client');

vi.mock('../FeedbackModal', () => ({
  FeedbackModal: () => null,
}));

import * as stories from './SpeedDialFAB.stories';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { LEAVE_REQUEST, LeaveRequest } from '@/lib/leaveGuard';
import { makeQueryClient } from '@/lib/queryClient';

import type { PropsWithChildren } from 'react';

const { Authenticated, Unauthenticated } = composeStories(stories);

const QueryWrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={makeQueryClient({ retry: false })}>
    {children}
  </QueryClientProvider>
);

describe('SpeedDialFAB', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    mockPush.mockClear();
  });

  describe('レンダリング', () => {
    // SD-C01: FABボタンがレンダリングされる
    it('FABボタンがレンダリングされる', () => {
      render(<Authenticated />);

      expect(
        screen.getByRole('button', { name: 'メニューを開く' }),
      ).toBeInTheDocument();
    });
  });

  describe('画面の移動', () => {
    it('保存していない変更で止められた移動は、確認のあとで行う', async () => {
      const stopped = vi.fn((event: Event) => event.preventDefault());
      document.addEventListener(LEAVE_REQUEST, stopped, { once: true });
      const user = userEvent.setup();
      render(<Authenticated />);
      const fab = screen.getByRole('button', { name: 'メニューを開く' });
      await user.click(fab);
      await user.click(screen.getByRole('button', { name: '募集を探す' }));

      // 確認を取りやめたときに戻れるよう、隠れない要素にフォーカスがある
      expect(fab).toHaveFocus();
      expect(mockPush).not.toHaveBeenCalled();

      const request = stopped.mock.calls[0]?.[0];
      if (!(request instanceof LeaveRequest))
        throw new Error('離れる合図が届いていません');
      request.leave();
      expect(mockPush).toHaveBeenCalledExactlyOnceWith('/recruitments');
    });
  });

  describe('メニュー展開', () => {
    // SD-C02: FABクリックでメニューが展開される
    it('FABクリックでメニューが展開される', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      const fab = screen.getByRole('button', { name: 'メニューを開く' });
      await user.click(fab);

      expect(
        screen.getByRole('region', { name: 'クイック操作' }),
      ).toBeVisible();
    });

    // SD-C07: オーバーレイタップでメニューが閉じる
    it('オーバーレイタップでメニューが閉じる', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      // メニューを開く
      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));
      expect(
        screen.getByRole('region', { name: 'クイック操作' }),
      ).toBeVisible();

      // オーバーレイをクリック
      const overlay = screen.getByTestId('speed-dial-overlay');
      await user.click(overlay);

      expect(
        screen.queryByRole('region', { name: 'クイック操作' }),
      ).not.toBeInTheDocument();
    });

    // SD-C08: Escapeキーでメニューが閉じる
    it('Escapeキーでメニューが閉じる', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      // メニューを開く
      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));
      expect(
        screen.getByRole('region', { name: 'クイック操作' }),
      ).toBeVisible();

      // Escapeキー押下
      await user.keyboard('{Escape}');

      expect(
        screen.queryByRole('region', { name: 'クイック操作' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('認証済みユーザー', () => {
    // SD-C03: 認証済みユーザーに7項目表示される
    it('7項目のメニューが表示される', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));

      const menu = screen.getByRole('region', { name: 'クイック操作' });
      const items = within(menu).getAllByRole('button');

      expect(items).toHaveLength(8);
      expect(items[0]).toHaveTextContent('シナリオ登録');
      expect(items[1]).toHaveTextContent('セッション募集');
      expect(items[2]).toHaveTextContent('シナリオ検索');
      expect(items[3]).toHaveTextContent('シェア');
      expect(items[4]).toHaveTextContent('フィードバック');
      expect(items[5]).toHaveTextContent('みんなのフィードバックを見る');
      expect(items[6]).toHaveTextContent('募集を探す');
      expect(items[7]).toHaveTextContent('サービスについて');
    });

    // SD-C05: 認証済みメニューにディバイダーがある
    it('アクション系とユーティリティ系の間にディバイダーがある', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));

      const menu = screen.getByRole('region', { name: 'クイック操作' });
      const dividers = within(menu).getAllByRole('separator');

      expect(dividers).toHaveLength(2);
    });

    // SD-C06: メニュー項目タップでアクション実行後に閉じる
    it('メニュー項目タップでアクション実行後に閉じる', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));

      // シェアをクリック
      const shareItem = screen.getByRole('button', { name: /シェア/ });
      await user.click(shareItem);

      // メニューが閉じる
      expect(
        screen.queryByRole('region', { name: 'クイック操作' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('シナリオ登録', () => {
    it(
      '「シナリオ登録」を押すと、クイック操作を閉じて登録の画面へ移る',
      { meta: { criteria: ['scenarios.new.entry.quick-action-to-form'] } },
      async () => {
        const user = userEvent.setup();
        render(<Authenticated />);

        await user.click(
          screen.getByRole('button', { name: 'メニューを開く' }),
        );
        await user.click(screen.getByRole('button', { name: 'シナリオ登録' }));

        expect(mockPush.mock.calls).toEqual([['/scenarios/new']]);
        expect(
          screen.queryByRole('region', { name: 'クイック操作' }),
        ).not.toBeInTheDocument();
      },
    );
  });

  describe('未認証ユーザー', () => {
    // SD-C04: 未認証ユーザーに4項目表示される
    it('4項目のメニューが表示される', async () => {
      const user = userEvent.setup();
      render(<Unauthenticated />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));

      const menu = screen.getByRole('region', { name: 'クイック操作' });
      const items = within(menu).getAllByRole('button');

      expect(items).toHaveLength(5);
      expect(items[0]).toHaveTextContent('シナリオ検索');
      expect(items[1]).toHaveTextContent('シェア');
      expect(items[2]).toHaveTextContent('ログイン');
      expect(items[3]).toHaveTextContent('募集を探す');
      expect(items[4]).toHaveTextContent('サービスについて');
    });

    // SD-C09: 未認証ユーザーにシナリオ登録が表示されない
    it(
      'シナリオ登録が表示されない',
      {
        meta: {
          criteria: ['scenarios.new.access.guest-entry-hidden-quick-action'],
        },
      },
      async () => {
        const user = userEvent.setup();
        render(<Unauthenticated />);

        await user.click(
          screen.getByRole('button', { name: 'メニューを開く' }),
        );

        const menu = screen.getByRole('region', { name: 'クイック操作' });
        expect(menu).toHaveTextContent('シナリオ検索');
        expect(menu).not.toHaveTextContent('シナリオ登録');
      },
    );

    // SD-C10: 未認証ユーザーにログインが表示される
    it('ログインが表示される', async () => {
      const user = userEvent.setup();
      render(<Unauthenticated />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));

      expect(
        screen.getByRole('button', { name: /ログイン/ }),
      ).toBeInTheDocument();
    });
  });

  describe('アクセシビリティ', () => {
    // SD-A01: FABに aria-label="メニューを開く" がある
    it('FABに aria-label="メニューを開く" がある', () => {
      render(<Authenticated />);

      const fab = screen.getByRole('button', { name: 'メニューを開く' });
      expect(fab).toHaveAttribute('aria-label', 'メニューを開く');
    });

    // SD-A02: aria-expanded が展開状態に応じて変化する
    it('aria-expanded が展開状態に応じて変化する', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      const fab = screen.getByRole('button', { name: 'メニューを開く' });

      // 閉じた状態
      expect(fab).toHaveAttribute('aria-expanded', 'false');

      // 開く
      await user.click(fab);
      expect(fab).toHaveAttribute('aria-expanded', 'true');
    });

    // SD-A03: 操作群として名前が付いている
    it('操作群に名前が付いている', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));

      expect(
        screen.getByRole('region', { name: 'クイック操作' }),
      ).toBeInTheDocument();
    });

    // SD-A04: メニュー項目を通常のボタンとして操作できる
    it('メニュー項目を通常のボタンとして操作できる', async () => {
      const user = userEvent.setup();
      render(<Authenticated />);

      await user.click(screen.getByRole('button', { name: 'メニューを開く' }));

      const menu = screen.getByRole('region', { name: 'クイック操作' });
      const items = within(menu).getAllByRole('button');

      expect(items.length).toBeGreaterThan(0);
    });
  });

  it(
    '「シナリオ検索」を押すと、画面を移らずにクイック検索が開き、閉じるとメニューのボタンにフォーカスが戻る',
    {
      meta: {
        criteria: [
          'scenarios.quick-search.open.menu#desktop',
          'scenarios.quick-search.a11y.return-focus',
        ],
      },
    },
    async () => {
      mockVisibleClientRects();
      const user = userEvent.setup();
      render(<Authenticated />, { wrapper: QueryWrapper });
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
});
