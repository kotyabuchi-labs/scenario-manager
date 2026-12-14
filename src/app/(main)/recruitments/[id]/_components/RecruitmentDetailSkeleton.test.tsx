// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RecruitmentDetailSkeleton } from './RecruitmentDetailSkeleton';

describe('RecruitmentDetailSkeleton', () => {
  it('募集詳細の読み込みを一度伝え、画面の形を読み上げから隠す', () => {
    const { unmount } = render(<RecruitmentDetailSkeleton />);
    const status = screen.getByRole('status', {
      name: '募集の詳細を読み込み中',
    });

    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
    expect(status).not.toHaveAttribute('aria-busy');
    expect(within(status).queryByRole('article')).not.toBeInTheDocument();
    expect(
      within(status).getByRole('article', { hidden: true }),
    ).toBeInTheDocument();
    unmount();
  });
});
