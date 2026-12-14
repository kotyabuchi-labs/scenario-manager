import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import * as stories from './BasicSection.stories';

const { Empty, Filled, WithErrors } = composeStories(stories);

it('未選択のシステムとハンドアウト形式を選べる', async () => {
  const user = userEvent.setup();
  render(<Empty />);

  const section = screen.getByRole('region', { name: '基本' });
  const system = within(section).getByRole('combobox', {
    name: 'ゲームシステム',
  });
  expect(system).toHaveTextContent('選択してください');

  await user.click(system);
  await user.click(await screen.findByRole('option', { name: 'インセイン' }));
  await waitFor(() => expect(system).toHaveTextContent('インセイン'));

  const handout = within(section).getByRole('radio', { name: '秘匿' });
  expect(handout).not.toBeChecked();
  await user.click(handout);
  expect(handout).toBeChecked();
});

it('サムネイル画像を外すと画像を選ぶボタンに戻る', async () => {
  const user = userEvent.setup();
  render(<Filled />);

  expect(
    screen.getByRole('img', { name: 'サムネイル画像のプレビュー' }),
  ).toBeVisible();
  await user.click(
    screen.getByRole('button', { name: 'サムネイル画像を外す' }),
  );
  expect(screen.getByRole('button', { name: '画像を選ぶ' })).toHaveFocus();
  expect(
    screen.queryByRole('img', { name: 'サムネイル画像のプレビュー' }),
  ).not.toBeInTheDocument();
});

it('必須項目のエラーを対応する入力欄の説明として関連付ける', () => {
  render(<WithErrors />);

  expect(screen.getByText('シナリオ名は必須です')).toBeVisible();
  expect(screen.getByText('システムを選択してください')).toBeVisible();
  expect(screen.getByText('ハンドアウト形式を選択してください')).toBeVisible();
  expect(
    screen.getByRole('textbox', { name: 'シナリオ名' }),
  ).toHaveAccessibleDescription('シナリオ名は必須です');
  expect(
    screen.getByRole('combobox', { name: 'ゲームシステム' }),
  ).toHaveAccessibleDescription('システムを選択してください');
  expect(
    screen.getByRole('radiogroup', { name: 'ハンドアウト形式' }),
  ).toHaveAccessibleDescription('ハンドアウト形式を選択してください');
});

it('画像と作者名のエラーを対応する入力欄の説明として関連付ける', () => {
  render(
    <Empty
      errors={{
        scenarioImage: { type: 'custom', message: '画像を確認してください' },
        author: {
          type: 'too_big',
          message: '作者名は100文字以内で入力してください',
        },
      }}
    />,
  );

  expect(
    screen.getByRole('button', { name: '画像を選ぶ' }),
  ).toHaveAccessibleDescription('画像を確認してください');
  expect(
    screen.getByRole('textbox', { name: '作者名' }),
  ).toHaveAccessibleDescription('作者名は100文字以内で入力してください');
});
