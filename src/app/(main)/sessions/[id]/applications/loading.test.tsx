import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ApplicationsLoading from './loading';

describe('ApplicationsLoading', () => {
  it('申請一覧の読み込みを1つのステータスで通知する', () => {
    render(<ApplicationsLoading />);

    const status = screen.getByRole('status', { name: '申請を読み込み中' });
    expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
  });
});
