import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionShell } from '../_components/SessionShell';
import { SessionsBrowseRoute } from './SessionsBrowseRoute';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { AuthPopupListener } from '@/app/(main)/_components/MainLayoutContent/AuthPopupListener';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AUTH_FLOW_ID_KEY } from '@/lib/authReturnTo';
import { err } from '@/types/result';

const { push, refresh, signInWithOAuth } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  signInWithOAuth: vi.fn(),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ push, refresh }),
}));
vi.mock('@/context', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, isNewUser: false }),
}));
vi.mock('@/lib/currentUser', () => ({
  getCurrentUserId: async () => err({ reason: 'unauthenticated', message: '' }),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}));

const MESSAGE = '参加予定を確認するにはログインが必要です';

const openAsGuest = async (href = '/sessions') => {
  window.history.replaceState(null, '', href);
  const list = await SessionsBrowseRoute();
  render(
    <JotaiProvider>
      <AuthPopupListener />
      <AuthPromptProvider>
        <SessionShell basePath="/sessions" list={list} />
      </AuthPromptProvider>
    </JotaiProvider>,
    {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: window.location.search,
      }),
    },
  );
  return userEvent.setup();
};

beforeEach(() => {
  mockVisibleClientRects();
  vi.spyOn(globalThis, 'fetch');
  signInWithOAuth.mockResolvedValue({
    data: { url: 'https://discord.example/authorize' },
    error: null,
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('未ログインで開いたセッション一覧', () => {
  it(
    'ログインの案内だけを出し、セッションも左の列も出さない',
    {
      meta: {
        criteria: [
          'sessions.list.access.guest-login-prompt',
          'sessions.list.access.guest-no-side-panel',
        ],
      },
    },
    async () => {
      await openAsGuest();
      expect(screen.getByText(MESSAGE)).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'ログイン / 新規登録' }),
      ).toBeVisible();

      expect(screen.queryAllByRole('article')).toEqual([]);
      expect(screen.queryAllByRole('link')).toEqual([]);
      expect(screen.queryByText('表示の切り替え')).toBeNull();
      expect(screen.queryByText('次の開催まで')).toBeNull();
      expect(
        screen.queryByRole('region', { name: 'セッションカレンダー' }),
      ).toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
      // 出さないだけでなく、取得もしない
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it(
    '案内からログインすると、開いていた条件の一覧に戻る',
    {
      meta: {
        criteria: [
          'auth.return.original-page#sessions-prompt',
          'sessions.list.access.guest-return-after-login',
        ],
      },
    },
    async () => {
      const href = '/sessions?view=calendar&month=2027-01&group=adjusting';
      vi.spyOn(window, 'open').mockReturnValue(null);
      const user = await openAsGuest(href);
      await user.click(
        screen.getByRole('button', { name: 'ログイン / 新規登録' }),
      );
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: 'Discordで続ける' }));
      await waitFor(() => expect(window.open).toHaveBeenCalledOnce());

      // ログインのポップアップから届く、成功の知らせ
      const channel = new BroadcastChannel('auth');
      channel.postMessage({
        flow: {
          provider: 'discord',
          isPopup: true,
          linkFrom: null,
          id: window.sessionStorage.getItem(AUTH_FLOW_ID_KEY),
        },
        type: 'success',
        redirectTo: '/home',
        isNewUser: false,
      });
      channel.close();
      await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith(href));
      expect(refresh).toHaveBeenCalledOnce();
    },
  );
});
