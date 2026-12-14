// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthPopupListener } from './AuthPopupListener';

import { useDiscordAuth } from '@/hooks/useDiscordAuth';
import { AUTH_RETURN_TO_KEY } from '@/lib/authReturnTo';

const routerCalls: string[] = [];
const addMessage = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: (href: string) => routerCalls.push(`push:${href}`),
    refresh: () => routerCalls.push('refresh'),
  }),
}));

vi.mock('@/hooks/useSystemMessage', () => ({
  useSystemMessageActions: () => ({ addMessage }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(),
}));

/** ヘッダーやボタンなど、ログインを始める入口の部品を模す。 */
const LoginEntry = () => {
  useDiscordAuth();
  return null;
};

const postAuthMessage = (message: unknown) => {
  const channel = new BroadcastChannel('auth');
  channel.postMessage(message);
  channel.close();
};

beforeEach(() => {
  routerCalls.length = 0;
  addMessage.mockClear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('AuthPopupListener', () => {
  it('ログインの入口が複数あっても、成功の通知は1回だけ出す', async () => {
    render(
      <>
        <LoginEntry />
        <LoginEntry />
        <LoginEntry />
        <AuthPopupListener />
      </>,
    );

    postAuthMessage({
      type: 'success',
      redirectTo: '/home',
      isNewUser: false,
      nickname: 'かぼっち',
    });

    await waitFor(() => expect(addMessage).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(addMessage).toHaveBeenCalledTimes(1);
    expect(addMessage).toHaveBeenCalledWith(
      'success',
      'おかえりなさい、かぼっちさん',
    );
  });

  it('戻り先へ移動してから表示を取り直す（移動で取り直しが捨てられないように）', async () => {
    window.sessionStorage.setItem(AUTH_RETURN_TO_KEY, '/sessions?view=list');
    render(<AuthPopupListener />);

    postAuthMessage({ type: 'success', redirectTo: '/home', isNewUser: false });

    await waitFor(() =>
      expect(routerCalls).toEqual(['push:/sessions?view=list', 'refresh']),
    );
  });

  it('新規ユーザーには通知を出さず、登録のために表示を取り直す', async () => {
    render(<AuthPopupListener />);

    postAuthMessage({ type: 'success', redirectTo: '/home', isNewUser: true });

    await waitFor(() => expect(routerCalls).toEqual(['push:/home', 'refresh']));
    expect(addMessage).not.toHaveBeenCalled();
  });

  it('失敗を受け取るとエラーを通知し、移動しない', async () => {
    render(<AuthPopupListener />);

    postAuthMessage({ type: 'error', message: '認証に失敗しました' });

    await waitFor(() =>
      expect(addMessage).toHaveBeenCalledWith('danger', '認証に失敗しました'),
    );
    expect(routerCalls).toEqual([]);
  });
});
