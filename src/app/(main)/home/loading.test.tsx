import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HomeLoading from './loading';

describe('HomeLoading', () => {
  it('ホームの読み込みを1つのステータスで通知する', () => {
    render(<HomeLoading />);

    const status = screen.getByRole('status', { name: 'ホームを読み込み中' });
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
  });
});
