import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RouteError } from './RouteError';

describe('RouteError', () => {
  it('失敗の文言を alert で伝え、再試行で onRetry を呼ぶ', async () => {
    const onRetry = vi.fn();
    render(
      <RouteError
        message="セッションを取得できませんでした"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'セッションを取得できませんでした',
    );
    await userEvent.click(screen.getByRole('button', { name: '再試行' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it(
    '取り直している間は再試行中の表示で押せず、また失敗したら押せる表示に戻る',
    { meta: { criteria: ['common.notice.retry-pending'] } },
    async () => {
      const response = Promise.withResolvers<void>();
      const onRetry = vi.fn(() => response.promise);
      render(
        <RouteError
          message="セッションを取得できませんでした"
          onRetry={onRetry}
        />,
      );
      const retry = screen.getByRole('button', { name: /再試行/ });

      await userEvent.click(retry);
      await waitFor(() =>
        expect(retry).toHaveAttribute('aria-disabled', 'true'),
      );
      await userEvent.click(retry);
      expect(onRetry).toHaveBeenCalledOnce();

      await act(async () => response.resolve());
      await waitFor(() =>
        expect(retry).not.toHaveAttribute('aria-disabled', 'true'),
      );
      await userEvent.click(retry);
      expect(onRetry).toHaveBeenCalledTimes(2);
    },
  );

  it(
    '取り直している間は、ボタンに「再取得中...」と表示する',
    { meta: { criteria: ['common.notice.retry-label#page'] } },
    async () => {
      const response = Promise.withResolvers<void>();
      render(
        <RouteError
          message="セッションを取得できませんでした"
          onRetry={() => response.promise}
        />,
      );
      await userEvent.click(screen.getByRole('button', { name: '再試行' }));
      expect(
        await screen.findByRole('button', { name: /再取得中\.\.\./ }),
      ).toBeVisible();
      await act(async () => response.resolve());
    },
  );
});
