import { ChannelKindIcon } from './ChannelKindIcon';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelKindIcon',
  component: ChannelKindIcon,
  args: { kind: 'text' },
} satisfies Meta<typeof ChannelKindIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: 'テキスト' };
export const Voice: Story = { name: 'ボイス', args: { kind: 'voice' } };
