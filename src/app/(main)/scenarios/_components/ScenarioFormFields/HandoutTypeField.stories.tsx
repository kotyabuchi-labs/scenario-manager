import { useState } from 'react';
import { expect, fn } from 'storybook/test';

import { HandoutTypeField } from './HandoutTypeField';

import { HandoutTypes } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Pages/Scenarios/共通/Components/HandoutTypeField',
  component: HandoutTypeField,
  args: { onChange: fn() },
  render: (args) => {
    const [value, setValue] = useState(args.value);

    return (
      <HandoutTypeField
        {...args}
        value={value}
        onChange={(selected) => {
          setValue(selected);
          args.onChange(selected);
        }}
      />
    );
  },
} satisfies Meta<typeof HandoutTypeField>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Unselected: Story = {
  name: '未選択',
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radio', { name: 'なし' })).not.toBeChecked();
  },
};

export const Selected: Story = {
  name: '選択済み',
  args: { value: HandoutTypes.SECRET.value },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radio', { name: '秘匿' })).toBeChecked();
  },
};

export const WithError: Story = {
  name: 'エラー',
  args: { error: { message: 'ハンドアウト形式を選択してください' } },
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

export const ErrorMobile: Story = {
  ...WithError,
  name: 'エラー（スマホ）',
  globals: mobile,
};
