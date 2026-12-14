import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import * as stories from './ImportReadSection.stories';

const { Loaded, PartiallyLoaded } = composeStories(stories);

it('読み込めた値だけにバッジを付け、取れなかった欄への手入力も受け付ける', async () => {
  const user = userEvent.setup();
  render(<PartiallyLoaded />);

  const section = screen.getByRole('region', { name: '読み込んだ項目' });
  const players = within(section).getByRole('group', { name: 'プレイ人数' });
  expect(within(players).getByText('読み込み')).toBeVisible();
  expect(
    within(players).getByRole('spinbutton', { name: '最大プレイ人数' }),
  ).toHaveValue('3');
  expect(
    within(players).getByRole('spinbutton', { name: '最小プレイ人数' }),
  ).toHaveValue('');
  expect(within(section).getAllByText('読み込み')).toHaveLength(1);

  const name = within(section).getByRole('textbox', { name: 'シナリオ名' });
  await user.type(name, '手入力のシナリオ');
  expect(name).toHaveValue('手入力のシナリオ');
  expect(within(section).queryByText('直した')).not.toBeInTheDocument();
});

it('読み込んだシナリオ名を直すとバッジが変わり、元に戻せる', async () => {
  const user = userEvent.setup();
  render(<Loaded />);
  const name = screen.getByRole('textbox', { name: 'シナリオ名' });
  expect(name).toHaveValue('霧の向こうの灯台');
  expect(screen.getAllByText('読み込み')).toHaveLength(6);

  await user.clear(name);
  await user.type(name, '修正後の名前');
  expect(name).toHaveValue('修正後の名前');
  expect(screen.getByText('直した')).toBeVisible();
  expect(screen.getAllByText('読み込み')).toHaveLength(5);

  await user.click(
    screen.getByRole('button', { name: 'シナリオ名を元に戻す' }),
  );
  expect(name).toHaveValue('霧の向こうの灯台');
  expect(name).toHaveFocus();
  expect(screen.queryByText('直した')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'シナリオ名を元に戻す' }),
  ).not.toBeInTheDocument();
  expect(screen.getAllByText('読み込み')).toHaveLength(6);
});

it('プレイ時間を時間単位で編集し、最小値だけ元に戻せる', async () => {
  const user = userEvent.setup();
  render(<Loaded />);
  const range = screen.getByRole('group', { name: 'プレイ時間' });
  const min = within(range).getByRole('spinbutton', {
    name: '最小プレイ時間（時間）',
  });
  const max = within(range).getByRole('spinbutton', {
    name: '最大プレイ時間（時間）',
  });
  expect(min).toHaveValue('2');

  await user.clear(min);
  await user.type(min, '3');
  expect(min).toHaveValue('3');
  expect(within(range).getByText('直した')).toBeVisible();
  await user.click(
    within(range).getByRole('button', { name: '最小プレイ時間を元に戻す' }),
  );

  // Ark の NumberInput は外から変えた値を次のフレームで入力欄に書き込む
  await waitFor(() => expect(min).toHaveValue('2'));
  expect(max).toHaveValue('4');
  expect(min).toHaveFocus();
  expect(within(range).getAllByText('読み込み')).toHaveLength(2);
});
