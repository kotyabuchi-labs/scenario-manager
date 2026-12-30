import { fn } from 'storybook/test';

import { ChannelAccessField } from './ChannelAccessField';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelAccessField',
  component: ChannelAccessField,
  args: {
    labelId: 'access-label',
    value: 'read',
    canAllowEveryone: true,
    onChange: fn(),
  },
  decorators: [
    (Story) => (
      <>
        <span id="access-label">権限</span>
        <Story />
      </>
    ),
  ],
} satisfies Meta<typeof ChannelAccessField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const PerPlayer: Story = {
  name: 'PLごとのチャンネル',
  args: { value: 'write', canAllowEveryone: false },
};
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
