import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ScheduleConfirmLoading from './loading';

describe('ScheduleConfirmLoading', () => {
  it('日程の確定の読み込み中を通知する', () => {
    render(<ScheduleConfirmLoading />);

    expect(
      screen.getByRole('status', { name: '日程の確定を読み込み中' }),
    ).toBeInTheDocument();
  });
});
