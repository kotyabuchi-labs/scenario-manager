// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ProfileLoading from './loading';

describe('ProfileLoading', () => {
  it('読み込み中の状態を一度伝える', () => {
    const { container } = render(<ProfileLoading />);

    const status = screen.getByRole('status', {
      name: 'プロフィール設定を読み込み中',
    });
    expect(container.querySelectorAll('[data-browse-panel]')).toHaveLength(2);
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
  });
});
