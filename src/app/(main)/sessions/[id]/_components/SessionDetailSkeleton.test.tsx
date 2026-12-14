// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionDetailSkeleton } from './SessionDetailSkeleton';

describe('SessionDetailSkeleton', () => {
  it('読み込み状態だけを伝え、詳細の形を読み上げから隠す', () => {
    const { unmount } = render(<SessionDetailSkeleton />);

    const status = screen.getByRole('status', {
      name: 'セッション詳細を読み込み中',
    });
    expect(status).not.toHaveAttribute('aria-busy');
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
    expect(
      within(status).getByRole('article', { hidden: true }),
    ).toBeInTheDocument();
    expect(within(status).queryByRole('article')).not.toBeInTheDocument();
    expect(
      status.querySelector('[data-browse-panel-detail-aside]'),
    ).toBeInTheDocument();

    unmount();
  });
});
