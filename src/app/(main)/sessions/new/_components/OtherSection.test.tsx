import { composeStories } from '@storybook/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import * as stories from './OtherSection.stories';

const { Unscheduled } = composeStories(stories);

describe('OtherSection', () => {
  it('日時の行を追加・削除できる', async () => {
    const user = userEvent.setup();
    render(<Unscheduled />);

    await user.click(screen.getByRole('radio', { name: '日時を指定' }));
    expect(
      await screen.findByRole('group', { name: '日時の入力' }),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText('開催開始日時 1')).toBeInTheDocument();
    expect(screen.getByLabelText('開催終了日時 1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '日時を追加' }));
    expect(await screen.findByLabelText('開催開始日時 2')).toBeInTheDocument();
    expect(screen.getByLabelText('開催終了日時 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '日時を削除 2' }));
    await waitFor(() => {
      expect(screen.queryByLabelText('開催開始日時 2')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('開催終了日時 2')).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText('開催開始日時 1')).toBeInTheDocument();
  });

  it(
    'スケジュール調整に切り替えると日時の入力を隠し、戻すと入力した日時が残っている',
    {
      meta: {
        criteria: [
          'sessions.new.schedule.mode',
          'sessions.new.schedule.keep-dates',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      render(<Unscheduled />);
      const adjust = screen.getByRole('radio', { name: 'スケジュール調整' });
      const specify = screen.getByRole('radio', { name: '日時を指定' });
      expect(adjust).toBeChecked();
      expect(screen.queryByLabelText('開催開始日時 1')).not.toBeInTheDocument();

      await user.click(specify);
      fireEvent.change(await screen.findByLabelText('開催開始日時 1'), {
        target: { value: '2027-01-10T20:00' },
      });
      await user.click(adjust);
      expect(screen.queryByLabelText('開催開始日時 1')).not.toBeInTheDocument();

      await user.click(specify);
      expect(await screen.findByLabelText('開催開始日時 1')).toHaveValue(
        '2027-01-10T20:00',
      );
    },
  );
});
