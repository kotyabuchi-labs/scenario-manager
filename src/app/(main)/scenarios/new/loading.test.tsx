// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ScenarioNewLoading from './loading';

describe('ScenarioNewLoading', () => {
  it('読み込み中の状態を一度伝える', () => {
    render(<ScenarioNewLoading />);

    const status = screen.getByRole('status', {
      name: 'シナリオ登録を読み込み中',
    });
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
  });
});
