// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import UserProfileLoading from './loading';

describe('UserProfileLoading', () => {
  it('左右のパネルを表示し、読み込み中の状態を一度伝える', () => {
    const { container } = render(<UserProfileLoading />);

    const status = screen.getByRole('status', {
      name: '公開プロフィールを読み込み中',
    });
    expect(
      Array.from(container.querySelectorAll('[data-browse-panel]'), (panel) =>
        panel.getAttribute('data-browse-panel'),
      ),
    ).toEqual(['list', 'detail']);
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
  });
});
