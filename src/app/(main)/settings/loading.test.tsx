// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SettingsLoading from './loading';

describe('SettingsLoading', () => {
  it('読み込み中の状態を一度伝える', () => {
    render(<SettingsLoading />);

    const status = screen.getByRole('status', {
      name: 'アプリ設定を読み込み中',
    });
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
  });
});
