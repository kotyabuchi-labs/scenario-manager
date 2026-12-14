import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SubmitAvailabilityLoading from './loading';

describe('SubmitAvailabilityLoading', () => {
  it('スケジュールの提出の読み込み中を通知する', () => {
    render(<SubmitAvailabilityLoading />);

    expect(
      screen.getByRole('status', { name: 'スケジュールの提出を読み込み中' }),
    ).toBeInTheDocument();
  });
});
