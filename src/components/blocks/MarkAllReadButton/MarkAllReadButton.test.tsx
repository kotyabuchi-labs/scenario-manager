import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fn } from 'storybook/test';
import { describe, expect, it } from 'vitest';

import * as stories from './MarkAllReadButton.stories';

const { Default, NoUnread } = composeStories(stories);

describe('MarkAllReadButton', () => {
  it('未読があれば押せる状態で出し、押すと onClick が呼ばれる', async () => {
    const onClick = fn();
    render(<Default onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'すべて既読にする' });
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('未読が無ければ、フォーカスを残したまま押せない状態（aria-disabled）で出す', () => {
    render(<NoUnread />);
    const button = screen.getByRole('button', { name: 'すべて既読にする' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
  });
});
