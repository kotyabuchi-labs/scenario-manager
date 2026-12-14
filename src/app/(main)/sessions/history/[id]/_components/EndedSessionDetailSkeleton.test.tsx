// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EndedSessionDetailSkeleton } from './EndedSessionDetailSkeleton';

describe('EndedSessionDetailSkeleton', () => {
  it('読み込み状態を1つだけ通知し、目次やリンクを描画しない', () => {
    render(<EndedSessionDetailSkeleton />);

    const status = screen.getByRole('status', {
      name: 'セッションを読み込み中',
    });
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
    expect(
      screen.queryByRole('navigation', { hidden: true }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { hidden: true }),
    ).not.toBeInTheDocument();
    expect(
      status.querySelector('[data-browse-panel-detail-toc]'),
    ).not.toBeInTheDocument();
  });
});
