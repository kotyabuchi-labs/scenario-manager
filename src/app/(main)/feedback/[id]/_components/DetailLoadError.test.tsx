import { startTransition } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DetailLoadError } from './DetailLoadError';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
}));

beforeEach(() => {
  refresh.mockReset();
});

describe('DetailLoadError', () => {
  it(
    '「再試行」で取り直している間だけ、ボタンに「再取得中...」と出し、もう一度押せない',
    { meta: { criteria: ['common.notice.retry-label#feedback-detail'] } },
    async () => {
      const user = userEvent.setup();
      const { promise, resolve } = Promise.withResolvers<void>();
      // router.refresh() と同じく、取り直しが終わるまで画面の更新を待たせる
      refresh.mockImplementation(() => startTransition(() => promise));
      render(<DetailLoadError subject="コメント" />);
      const message =
        'コメントを取得できませんでした。時間をおいてもう一度お試しください。';
      const status = screen.getByRole('status');
      const retry = screen.getByRole('button', { name: '再試行' });

      await user.click(retry);
      expect(status).toHaveTextContent('読み込んでいます');
      expect(retry).toHaveTextContent('再取得中...');
      expect(retry).toHaveAttribute('aria-disabled', 'true');
      await user.click(retry);
      expect(refresh).toHaveBeenCalledTimes(1);

      resolve();
      await waitFor(() => expect(status).toHaveTextContent(message));
      expect(retry).toHaveAccessibleName('再試行');
      expect(retry).not.toHaveAttribute('aria-disabled', 'true');
    },
  );
});
