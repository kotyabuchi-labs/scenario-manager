import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import * as stories from './ImportRequiredSection.stories';

const { Empty, WithErrors } = composeStories(stories);

it('ゲームシステムとハンドアウト形式を未選択から選べる', async () => {
  const user = userEvent.setup();
  render(<Empty />);

  const section = screen.getByRole('region', { name: '自分で選ぶ項目' });
  const system = within(section).getByRole('combobox', {
    name: 'ゲームシステム',
  });
  const handout = within(section).getByRole('radiogroup', {
    name: 'ハンドアウト形式',
  });
  expect(
    within(handout).queryByRole('radio', { checked: true }),
  ).not.toBeInTheDocument();

  await user.click(system);
  const option = await screen.findByRole('option', { name: 'インセイン' });
  await user.click(option);
  expect(system).toHaveTextContent('インセイン');

  const secret = within(handout).getByRole('radio', { name: '秘匿' });
  await user.click(secret);
  expect(secret).toBeChecked();
});

it('欄に対応する必須エラーを関連付ける', () => {
  render(<WithErrors />);

  expect(
    screen.getByRole('combobox', { name: 'ゲームシステム' }),
  ).toHaveAccessibleDescription('システムを選択してください');
  expect(
    screen.getByRole('radiogroup', { name: 'ハンドアウト形式' }),
  ).toHaveAccessibleDescription('ハンドアウト形式を選択してください');
});
