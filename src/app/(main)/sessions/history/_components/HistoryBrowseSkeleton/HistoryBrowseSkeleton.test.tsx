// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HistoryBrowseSkeleton } from './HistoryBrowseSkeleton';

describe('HistoryBrowseSkeleton', () => {
  it('履歴全体の読み込みを一度だけ通知し、一覧の形を3行表示する', () => {
    render(<HistoryBrowseSkeleton />);

    const status = screen.getByRole('status', {
      name: '過去のセッションを読み込み中',
    });
    expect(status).toBeInTheDocument();
    expect(screen.getAllByRole('status', { hidden: true })).toHaveLength(1);
    expect(
      within(status).getAllByRole('listitem', { hidden: true }),
    ).toHaveLength(3);
  });
});
