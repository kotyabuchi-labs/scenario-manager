import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PushMessageListener } from './PushMessageListener';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';

/** Service Worker から知らせが届いた画面 */
const renderListener = () => {
  const serviceWorker = Object.assign(new EventTarget(), {
    startMessages: vi.fn(),
  });
  vi.stubGlobal('navigator', { serviceWorker });
  const queryClient = createTestQueryClient();
  const refetch = vi.spyOn(queryClient, 'refetchQueries');
  const view = render(<PushMessageListener />, {
    wrapper: createQueryTestWrapper({ queryClient }),
  });
  const receive = (type = 'push-received') => {
    const reply = vi.fn();
    act(() => {
      serviceWorker.dispatchEvent(
        Object.assign(new Event('message'), {
          data: { type },
          ports: [{ postMessage: reply }],
        }),
      );
    });
    return reply;
  };
  return { ...view, serviceWorker, refetch, receive };
};

afterEach(() => vi.unstubAllGlobals());

describe('見ている間に届いたプッシュ通知', () => {
  it('ヘッダーの件数を取り直し、知らせたと答える', () => {
    const { serviceWorker, refetch, receive } = renderListener();
    expect(serviceWorker.startMessages).toHaveBeenCalledOnce();

    expect(receive()).toHaveBeenCalledOnce();

    expect(refetch).toHaveBeenCalledExactlyOnceWith({
      queryKey: notificationKeys.summary,
    });
  });

  it('ほかの知らせには答えない', () => {
    const { refetch, receive } = renderListener();
    expect(receive('other')).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });

  it(
    '届いたことを、続けて届いた分も読み上げで伝える',
    { meta: { criteria: ['settings.push.while-viewing-announced'] } },
    () => {
      const { receive } = renderListener();
      receive();
      const notice = screen.getByText('新しい通知が1件届きました');
      expect(notice).toHaveAttribute('aria-live', 'polite');
      receive();
      expect(notice).toHaveTextContent('新しい通知が2件届きました');
    },
  );

  it('画面が無くなったあとは答えない', () => {
    const { unmount, receive } = renderListener();
    unmount();
    expect(receive()).not.toHaveBeenCalled();
  });
});
