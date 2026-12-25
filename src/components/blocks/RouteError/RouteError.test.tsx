import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RouteError } from './RouteError';

describe('RouteError', () => {
  it('失敗の文言を alert で伝え、再試行で onRetry を呼ぶ', async () => {
    const onRetry = vi.fn();
    render(<RouteError message="取得に失敗しました" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('取得に失敗しました');
    await userEvent.click(screen.getByRole('button', { name: '再試行' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('再試行の結果を待つ間は、もう一度押しても onRetry を呼ばない', async () => {
    const onRetry = vi.fn();
    render(
      <RouteError message="取得に失敗しました" onRetry={onRetry} pending />,
    );

    const retry = screen.getByRole('button', { name: /再取得中/ });
    expect(retry).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(retry);
    expect(onRetry).not.toHaveBeenCalled();
  });
});
