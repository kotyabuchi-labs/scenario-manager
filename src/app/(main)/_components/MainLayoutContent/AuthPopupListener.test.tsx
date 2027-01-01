// @vitest-environment jsdom
import { Suspense, use, useState } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getDefaultStore } from 'jotai';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthPopupListener } from './AuthPopupListener';
import { LoginProgressDialog } from './LoginProgressDialog';

import { useLogin } from '@/hooks/useLogin';
import {
  type AuthOutcome,
  type AuthResult,
  LOGIN_OPERATION,
} from '@/lib/authResult';
import { AUTH_FLOW_ID_KEY, AUTH_RETURN_TO_KEY } from '@/lib/authReturnTo';
import { setLoginPopupAtom } from '@/store/loginPopup';

import type { AuthFlow } from '@/lib/authFlow';

const routerCalls: string[] = [];
let onPush: () => void = () => {};
const addMessage = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: (href: string) => {
      routerCalls.push(`push:${href}`);
      onPush();
    },
    refresh: () => routerCalls.push('refresh'),
  }),
}));

vi.mock('@/hooks/useSystemMessage', () => ({
  useSystemMessageActions: () => ({ addMessage }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(),
}));

const FLOW = {
  id: 'flow-here',
  provider: 'discord',
  isPopup: true,
  linkFrom: null,
} as const;
const OTHER_FLOW = { ...FLOW, id: 'flow-other-tab' };

/** ヘッダーやボタンなど、ログインを始める入口の部品を模す。 */
const LoginEntry = () => {
  useLogin();
  return null;
};

/** 認証の別ウィンドウを開いた状態にする。 */
const openLoginPopup = () => {
  const popup = { closed: false, close: vi.fn() };
  act(() =>
    getDefaultStore().set(setLoginPopupAtom, {
      window: popup,
      provider: 'discord',
      isLinking: false,
    }),
  );
  return popup;
};

/** 認証の別ウィンドウから結果を届ける。flow を渡さなければ、このタブで始めた認証の結果にする */
const postAuthMessage = (outcome: AuthOutcome, flow: AuthFlow = FLOW) => {
  const channel = new BroadcastChannel('auth');
  channel.postMessage({ ...outcome, flow } satisfies AuthResult);
  channel.close();
};

beforeEach(() => {
  routerCalls.length = 0;
  onPush = () => {};
  addMessage.mockClear();
  window.sessionStorage.clear();
  window.sessionStorage.setItem(AUTH_FLOW_ID_KEY, FLOW.id);
});

afterEach(() => {
  cleanup();
  getDefaultStore().set(setLoginPopupAtom, null);
  vi.useRealTimers();
});

describe('AuthPopupListener', () => {
  it(
    '認証が終わっても、戻り先の画面に切り替わるまでログイン中の表示を残し、後ろを操作させない',
    {
      meta: { criteria: ['auth.login.progress-block'] },
    },
    async () => {
      const nextPage = Promise.withResolvers<string>();
      const Page = () => {
        const [page, setPage] = useState<Promise<string> | null>(null);
        onPush = () => setPage(nextPage.promise);
        return <p>{isNil(page) ? '元の画面' : use(page)}</p>;
      };
      render(
        <>
          <Suspense>
            <Page />
          </Suspense>
          <AuthPopupListener />
        </>,
      );

      postAuthMessage({
        type: 'success',
        redirectTo: '/home',
        isNewUser: true,
      });

      expect(
        await screen.findByRole('dialog', { name: 'Discordでログイン中' }),
      ).toBeVisible();
      expect(document.body).toHaveStyle({ pointerEvents: 'none' });
      // 切り替え中は、もうやめられない
      expect(screen.queryByRole('button', { name: 'キャンセル' })).toBeNull();
      expect(screen.getByText('元の画面')).toBeInTheDocument();

      await act(async () => nextPage.resolve('ホーム'));

      expect(await screen.findByText('ホーム')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(document.body).not.toHaveStyle({ pointerEvents: 'none' });
    },
  );

  it('ログイン中の表示が閉じる動きの間、文言を前の段階に戻さない', () => {
    const onCancel = () => {};
    const { rerender } = render(
      <LoginProgressDialog
        auth={{ provider: 'google', isLinking: false }}
        isMoving
        onCancel={onCancel}
      />,
    );

    rerender(
      <LoginProgressDialog auth={null} isMoving={false} onCancel={onCancel} />,
    );

    expect(screen.queryByText(/^開いたウィンドウ/)).toBeNull();
    expect(screen.queryByText('Discordでログイン中')).toBeNull();
  });

  it('別ウィンドウが閉じてから結果が届いても、戻り先へ移る', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    window.sessionStorage.setItem(AUTH_RETURN_TO_KEY, '/sessions?view=list');
    render(<AuthPopupListener />);
    openLoginPopup().closed = true;

    act(() => vi.advanceTimersByTime(400));
    expect(window.sessionStorage.getItem(AUTH_FLOW_ID_KEY)).toBe(FLOW.id);
    postAuthMessage({ type: 'success', redirectTo: '/home', isNewUser: true });

    await vi.waitFor(() =>
      expect(routerCalls).toEqual(['push:/sessions?view=list', 'refresh']),
    );
  });

  it('認証の取り消しが届いても、別ウィンドウが開いている間は待ち、閉じたら元の画面に戻る', async () => {
    render(<AuthPopupListener />);
    const popup = openLoginPopup();

    postAuthMessage({ type: 'canceled' });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(popup.close).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeVisible();

    popup.closed = true;
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), {
      timeout: 3000,
    });
    expect(addMessage).not.toHaveBeenCalled();
    expect(routerCalls).toEqual([]);
  });

  it('自分でキャンセルしたあとに認証が終わっても、画面は移さずログインの状態だけを合わせる', async () => {
    window.sessionStorage.setItem(AUTH_RETURN_TO_KEY, '/sessions');
    render(<AuthPopupListener />);
    openLoginPopup();
    await userEvent.click(
      await screen.findByRole('button', { name: 'キャンセル' }),
    );

    postAuthMessage({ type: 'success', redirectTo: '/home', isNewUser: false });

    await waitFor(() => expect(routerCalls).toEqual(['refresh']));
  });

  it('ほかのタブで認証を取り消しても、このタブの認証は続ける', async () => {
    render(<AuthPopupListener />);
    const popup = openLoginPopup();

    postAuthMessage({ type: 'canceled' }, OTHER_FLOW);
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(popup.close).not.toHaveBeenCalled();
    expect(
      screen.getByRole('dialog', { name: 'Discordでログイン中' }),
    ).toHaveAccessibleDescription(
      '開いたウィンドウでログインを続けてください。',
    );
    expect(window.sessionStorage.getItem(AUTH_FLOW_ID_KEY)).toBe(FLOW.id);
  });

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
      LOGIN_OPERATION,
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

    postAuthMessage({ type: 'error' });

    await waitFor(() =>
      expect(addMessage).toHaveBeenCalledWith(
        'danger',
        'ログインできませんでした',
        LOGIN_OPERATION,
      ),
    );
    expect(routerCalls).toEqual([]);
  });

  it('ほかのタブで始めたログインでは、移動も通知もせずに表示だけを取り直す', async () => {
    render(<AuthPopupListener />);

    postAuthMessage({ type: 'error' }, OTHER_FLOW);
    postAuthMessage(
      { type: 'success', redirectTo: '/home', isNewUser: false },
      OTHER_FLOW,
    );

    await waitFor(() => expect(routerCalls).toEqual(['refresh']));
    expect(addMessage).not.toHaveBeenCalled();
  });

  it('前に終えたログインの戻り先を、ほかのタブのログインで使わない', async () => {
    window.sessionStorage.setItem(AUTH_RETURN_TO_KEY, '/sessions?view=list');
    render(<AuthPopupListener />);

    postAuthMessage({ type: 'canceled' });
    postAuthMessage(
      { type: 'success', redirectTo: '/home', isNewUser: false },
      OTHER_FLOW,
    );

    await waitFor(() => expect(routerCalls).toEqual(['refresh']));
  });
});
