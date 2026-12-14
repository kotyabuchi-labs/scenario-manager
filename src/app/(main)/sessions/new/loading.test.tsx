import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import NewSessionLoading from './loading';

describe('NewSessionLoading', () => {
  it('セッション作成の読み込み中を通知する', () => {
    render(<NewSessionLoading />);

    expect(
      screen.getByRole('status', { name: 'セッション作成を読み込み中' }),
    ).toBeInTheDocument();
  });
});
