// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ScenarioImportLoading from './loading';

describe('ScenarioImportLoading', () => {
  it('読み込み中の状態を一度伝える', () => {
    render(<ScenarioImportLoading />);

    const status = screen.getByRole('status', {
      name: '配布ページからの読み込みを準備中',
    });
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
  });
});
