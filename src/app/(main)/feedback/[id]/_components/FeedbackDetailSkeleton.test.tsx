// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FeedbackDetailSkeleton } from './FeedbackDetailSkeleton';

describe('FeedbackDetailSkeleton', () => {
  it('詳細の読み込み状態を一度だけ伝え、スケルトンを読み上げから隠す', () => {
    const { unmount } = render(<FeedbackDetailSkeleton />);

    const status = screen.getByRole('status', {
      name: 'フィードバックの詳細を読み込み中',
    });
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
    expect(status).not.toHaveAttribute('aria-busy');
    expect(
      within(status).getByRole('article', { hidden: true }),
    ).toBeInTheDocument();
    expect(within(status).queryByRole('article')).not.toBeInTheDocument();
    unmount();
  });
});
