import { useState } from 'react';
import { expect, fn } from 'storybook/test';

import { hoursToMinutes } from '../../playtimeUnits';
import { PlayRangeField } from './PlayRangeField';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Pages/Scenarios/共通/Components/PlayRangeField',
  component: PlayRangeField,
  args: {
    label: 'プレイ人数',
    unit: '人',
    onMinChange: fn(),
    onMaxChange: fn(),
  },
  render: (args) => {
    const [minValue, setMinValue] = useState(args.minValue);
    const [maxValue, setMaxValue] = useState(args.maxValue);

    return (
      <PlayRangeField
        {...args}
        minValue={minValue}
        maxValue={maxValue}
        onMinChange={(value) => {
          setMinValue(value);
          args.onMinChange(value);
        }}
        onMaxChange={(value) => {
          setMaxValue(value);
          args.onMaxChange(value);
        }}
      />
    );
  },
} satisfies Meta<typeof PlayRangeField>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Unselected: Story = {
  name: '未選択',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('spinbutton', { name: '最小プレイ人数' }),
    ).toHaveValue('');
  },
};

export const Selected: Story = {
  name: '選択済み',
  args: { minValue: 2, maxValue: 3 },
};

export const Playtime: Story = {
  name: 'プレイ時間',
  args: {
    label: 'プレイ時間',
    unit: '時間',
    minValue: hoursToMinutes(4),
    maxValue: hoursToMinutes(5),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('spinbutton', { name: '最小プレイ時間（時間）' }),
    ).toHaveValue('4');
  },
};

export const WithError: Story = {
  name: 'エラー',
  args: {
    minValue: 5,
    maxValue: 2,
    minError: { message: '最小プレイ人数は最大プレイ人数以下にしてください' },
    maxError: { message: '最大プレイ人数は最小プレイ人数以上にしてください' },
  },
};

export const UnselectedMobile: Story = {
  ...Unselected,
  name: '未選択（スマホ）',
  globals: mobile,
};

export const SelectedMobile: Story = {
  ...Selected,
  name: '選択済み（スマホ）',
  globals: mobile,
};

export const PlaytimeMobile: Story = {
  ...Playtime,
  name: 'プレイ時間（スマホ）',
  globals: mobile,
};

export const ErrorMobile: Story = {
  ...WithError,
  name: 'エラー（スマホ）',
  globals: mobile,
};
