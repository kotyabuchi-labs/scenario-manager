import { RouterProvider } from '@tanstack/react-router';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createScreenRouter } from './router';

import { getMainLayoutViewModel } from '@/app/(main)/viewModel';
import { getQueryClient } from '@/lib/queryClient';

import type { PropsWithChildren } from 'react';

// 画面のビルド（vite.config.ts）と同じ差し替え
vi.mock('next/link', () => import('./next/link'));
vi.mock('next/navigation', () => import('./next/navigation'));
vi.mock('@/app/(main)/viewModel');
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
  }),
}));
vi.mock('@/app/_components/DevTools', () => ({ DevTools: () => null }));
// 外枠の部品は確かめたいことに関わらないので、画面を移る操作だけを置く
vi.mock('@/app/(main)/_components/MainLayoutContent/MainLayoutContent', () => ({
  MainLayoutContent: ({
    isAuthenticated,
    children,
  }: PropsWithChildren<{ isAuthenticated: boolean }>) => {
    const router = useRouter();
    return (
      <>
        <p>{isAuthenticated ? 'ログイン中' : '未ログイン'}</p>
        <Link href="/privacy">移る</Link>
        <Link href="/privacy" onNavigate={(event) => event.preventDefault()}>
          止める
        </Link>
        <button type="button" onClick={() => router.refresh()}>
          取り直す
        </button>
        <main>{children}</main>
      </>
    );
  },
}));

const GUEST = {
  user: null,
  signupAccount: null,
  isUnavailable: false,
  needsDiscordDmAnswer: false,
};
const MEMBER = {
  ...GUEST,
  user: {
    userId: 'user-1',
    userName: 'member',
    discordId: null,
    nickname: 'メンバー',
    avatar: null,
    role: 'MEMBER' as const,
  },
};

const openTerms = () => {
  window.history.replaceState(null, '', '/terms');
  render(<RouterProvider router={createScreenRouter()} />);
};
// 本物の画面のプログラムを開いたときに読むので、ほかのテストと重なると時間がかかる
const findTitle = (name: string) =>
  screen.findByRole('heading', { level: 1, name }, { timeout: 4_000 });

describe('移した画面の土台', () => {
  beforeEach(() => {
    getQueryClient().clear();
    // 失敗をすぐ確かめる
    getQueryClient().setDefaultOptions({ queries: { retry: false } });
    vi.mocked(getMainLayoutViewModel).mockReset().mockResolvedValue(GUEST);
  });

  it('URL の画面を外枠の中に出し、リンクで別の画面へ移ると、題名とURLも変わる', async () => {
    openTerms();
    expect(await findTitle('利用規約')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: '移る' }));

    expect(await findTitle('プライバシーポリシー')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/privacy');
    expect(document.title).toContain('プライバシーポリシー');
    // 外枠の内容は、画面を移っても取り直さない
    expect(getMainLayoutViewModel).toHaveBeenCalledTimes(1);
  });

  it('新しいタブで開くクリックは、ブラウザーに任せる', async () => {
    openTerms();
    await findTitle('利用規約');
    const link = screen.getByRole('link', { name: '移る' });
    const click = createEvent.click(link, { ctrlKey: true });

    fireEvent(link, click);

    expect(click.defaultPrevented).toBe(false);
    expect(window.location.pathname).toBe('/terms');
  });

  it('離れる確認などで移動を止めたら、画面に留まる', async () => {
    openTerms();
    await findTitle('利用規約');

    await userEvent.click(screen.getByRole('link', { name: '止める' }));

    expect(window.location.pathname).toBe('/terms');
  });

  it('取り直すと、外枠の内容が新しくなる', async () => {
    openTerms();
    expect(await screen.findByText('未ログイン')).toBeInTheDocument();
    vi.mocked(getMainLayoutViewModel).mockResolvedValue(MEMBER);

    await userEvent.click(screen.getByRole('button', { name: '取り直す' }));

    expect(await screen.findByText('ログイン中')).toBeInTheDocument();
  });

  it(
    '外枠の読み取りに失敗したら、原因を出さずに失敗したことだけを知らせ、「再試行」で取り直す',
    { meta: { commonEvidence: ['root-error-retry'] } },
    async () => {
      vi.mocked(getMainLayoutViewModel).mockRejectedValue(
        new Error('connection to 10.0.0.5 failed'),
      );
      openTerms();
      expect(
        await screen.findByText('画面を読み込めませんでした'),
      ).toBeVisible();
      expect(
        screen
          .getAllByRole('alert')
          .map((alert) => alert.textContent)
          .join(''),
      ).toBe('画面を読み込めませんでした再試行');
      expect(screen.queryByText('未ログイン')).toBeNull();
      vi.mocked(getMainLayoutViewModel).mockResolvedValue(GUEST);

      await userEvent.click(screen.getByRole('button', { name: '再試行' }));

      expect(await findTitle('利用規約')).toBeInTheDocument();
    },
  );
});
