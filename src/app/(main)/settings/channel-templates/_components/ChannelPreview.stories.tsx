import { cocTemplate } from '../__mocks__/templates';
import { ChannelPreview } from './ChannelPreview';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelPreview',
  component: ChannelPreview,
  args: { channels: cocTemplate.channels },
} satisfies Meta<typeof ChannelPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
