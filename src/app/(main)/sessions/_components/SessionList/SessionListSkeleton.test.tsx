// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionListSkeleton } from './SessionListSkeleton';

describe('SessionListSkeleton', () => {
  it('一覧単位の名前と読み込み状態を伝え、既定で4件のカードを並べる', () => {
    const { unmount } = render(
      <SessionListSkeleton label="参加予定を読み込み中" />,
    );

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(
      screen.getByRole('status', { name: '参加予定を読み込み中' }),
    ).not.toHaveAttribute('aria-busy');
    expect(screen.getAllByRole('article', { hidden: true })).toHaveLength(4);
    unmount();
  });
});
