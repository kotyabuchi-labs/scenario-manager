import { fn } from 'storybook/test';

import { CopyField } from './CopyField';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/CopyField',
  component: CopyField,
  args: {
    label: 'ID',
    value: 'K7M2-QX9R-4TBN',
    copyResult: null,
    onCopy: fn(),
  },
} satisfies Meta<typeof CopyField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const LongValue: Story = {
  name: '長い値（スマホ）',
  args: {
    label: 'リンク',
    value:
      'https://scenario-manager.example.com/settings/channel-templates?share=K7M2-QX9R-4TBN',
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const Copied: Story = {
  name: 'コピーした',
  args: { copyResult: 'success' },
};
export const Failed: Story = {
  name: 'コピーに失敗',
  args: { copyResult: 'error' },
};
