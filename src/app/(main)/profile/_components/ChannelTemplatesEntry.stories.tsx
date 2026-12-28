import { ChannelTemplatesEntry } from './ChannelTemplatesEntry';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Profile/設定/Components/ChannelTemplatesEntry',
  component: ChannelTemplatesEntry,
} satisfies Meta<typeof ChannelTemplatesEntry>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
