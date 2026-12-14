import { useState } from 'react';
import { expect, fn } from 'storybook/test';

import { TagToggleField } from './TagToggleField';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Pages/Scenarios/共通/Components/TagToggleField',
  component: TagToggleField,
  args: {
    tags: [
      { tagId: 'horror', name: 'ホラー' },
      { tagId: 'mystery', name: 'ミステリー' },
      { tagId: 'exploration', name: '探索' },
      { tagId: 'closed', name: 'クローズド' },
      { tagId: 'beginner', name: '初心者向け' },
    ],
    value: [],
    onChange: fn(),
  },
  render: (args) => {
    const [value, setValue] = useState(args.value);

    return (
      <TagToggleField
        {...args}
        value={value}
        onChange={(selected) => {
          setValue(selected);
          args.onChange(selected);
        }}
      />
    );
  },
} satisfies Meta<typeof TagToggleField>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Unselected: Story = {
  name: '未選択',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'ホラー' }),
    ).toHaveAttribute('aria-pressed', 'false');
  },
};

export const Selected: Story = {
  name: '選択済み',
  args: { value: ['horror', 'closed'] },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'ホラー' }),
    ).toHaveAttribute('aria-pressed', 'true');
  },
};

export const WithError: Story = {
  name: 'エラー',
  args: { error: { message: '選択したタグが見つかりません' } },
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
