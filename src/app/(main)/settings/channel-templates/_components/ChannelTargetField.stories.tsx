import { fn } from 'storybook/test';

import { ChannelTargetField } from './ChannelTargetField';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelTargetField',
  component: ChannelTargetField,
  args: {
    target: 'all',
    slots: [],
    error: undefined,
    isSheet: false,
    onChange: fn(),
  },
} satisfies Meta<typeof ChannelTargetField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Slots: Story = {
  name: '特定のPC',
  args: { target: 'slots', slots: [1, 2] },
};
export const HasIssue: Story = {
  name: 'PC未選択',
  args: { target: 'slots', error: '対象のPCを1つ以上選んでください' },
};
export const SlotsMobile: Story = {
  name: '特定のPC（スマホ）',
  args: { target: 'slots', slots: [1, 2], isSheet: true },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
