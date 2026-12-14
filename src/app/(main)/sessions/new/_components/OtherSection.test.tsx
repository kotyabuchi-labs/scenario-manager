import { composeStories } from '@storybook/react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import * as stories from './OtherSection.stories';

const { Unscheduled } = composeStories(stories);

describe('OtherSection', () => {
  it('日時の行を追加・削除できる', async () => {
    const user = userEvent.setup();
    render(<Unscheduled />);

    await user.click(screen.getByRole('checkbox', { name: '開催日時を指定' }));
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
});
