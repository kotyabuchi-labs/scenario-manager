import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import * as stories from './ImportOptionalSection.stories';

const { Empty, Filled, WithErrors } = composeStories(stories);

it('概要は空から入力でき、文字数と著作権の注記が表示される', async () => {
  const user = userEvent.setup();
  render(<Empty />);

  const description = screen.getByRole('textbox', { name: 'シナリオ概要' });
  expect(description).toHaveValue('');
  expect(description).toHaveAccessibleDescription('0 / 2000');
  await user.type(description, '港で調査');
  expect(description).toHaveAccessibleDescription('4 / 2000');
  expect(
    screen.getByText(/概要文や画像は著作権保護のため手動入力としています/),
  ).toBeVisible();
});

it('選択したタグを外し、追加のタグを選べる', async () => {
  const user = userEvent.setup();
  render(<Filled />);

  const mystery = screen.getByRole('button', { name: 'ミステリー' });
  const horror = screen.getByRole('button', { name: 'ホラー' });
  expect(mystery).toHaveAttribute('aria-pressed', 'true');
  await user.click(mystery);
  await user.click(horror);
  expect(mystery).toHaveAttribute('aria-pressed', 'false');
  expect(horror).toHaveAttribute('aria-pressed', 'true');
});

it('概要欄に文字数とエラーを関連付ける', () => {
  render(<WithErrors />);

  expect(
    screen.getByRole('textbox', { name: 'シナリオ概要' }),
  ).toHaveAccessibleDescription(
    '0 / 2000 概要は2000文字以内で入力してください',
  );
});
