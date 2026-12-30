import { ChannelTemplatesEntry } from './ChannelTemplatesEntry';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/ChannelTemplatesEntry',
  component: ChannelTemplatesEntry,
  args: { templateCount: 2 },
} satisfies Meta<typeof ChannelTemplatesEntry>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const CountUnknown: Story = {
  name: '件数を取得できない',
  args: { templateCount: null },
};
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
