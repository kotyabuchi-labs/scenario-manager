// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ScenarioDetailSkeleton } from './ScenarioDetailSkeleton';

describe('ScenarioDetailSkeleton', () => {
  it('詳細の読み込みを一度伝え、目次と本文の形を読み上げから隠す', () => {
    const { unmount } = render(<ScenarioDetailSkeleton />);

    const status = screen.getByRole('status', {
      name: 'シナリオの詳細を読み込み中',
    });
    expect(status).not.toHaveAttribute('aria-busy');
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
    expect(
      within(status).getByRole('article', { hidden: true }),
    ).toBeInTheDocument();
    expect(within(status).queryByRole('article')).not.toBeInTheDocument();
    unmount();
  });
});
