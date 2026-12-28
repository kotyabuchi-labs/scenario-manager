import { startTransition } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SectionLoadError } from './SectionLoadError';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
}));

beforeEach(() => {
  refresh.mockReset();
});

describe('SectionLoadError', () => {
  it(
    '「再試行」を押すと取り直し、待つ間は読み込み中と伝えて、また失敗したら同じ文に戻る。ボタンには待つ間だけ「再取得中...」と出る',
    {
      meta: {
        commonEvidence: ['home-section-retry'],
        criteria: ['common.notice.retry-label#home-section'],
      },
    },
    async () => {
      const user = userEvent.setup();
      const { promise, resolve } = Promise.withResolvers<void>();
      // router.refresh() と同じく、取り直しが終わるまで画面の更新を待たせる
      refresh.mockImplementation(() => startTransition(() => promise));
      render(<SectionLoadError subject="日程" />);
      const message =
        '日程を取得できませんでした。時間をおいて再度お試しください';
      const status = screen.getByRole('status');
      const retry = screen.getByRole('button', { name: '再試行' });
      expect(status).toHaveTextContent(message);

      await user.click(retry);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(status).toHaveTextContent('読み込んでいます');
      expect(retry).toHaveAttribute('aria-disabled', 'true');
      expect(retry).toHaveTextContent('再取得中...');
      await user.click(retry);
      expect(refresh).toHaveBeenCalledTimes(1);

      resolve();
      await waitFor(() => expect(status).toHaveTextContent(message));
      expect(retry).not.toHaveAttribute('aria-disabled', 'true');
      expect(retry).toHaveAccessibleName('再試行');
    },
  );
});
