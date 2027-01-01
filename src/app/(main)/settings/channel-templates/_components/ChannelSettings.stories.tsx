import { fn } from 'storybook/test';

import { ChannelSettings } from './ChannelSettings';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelSettings',
  component: ChannelSettings,
  args: {
    channel: {
      name: '共通情報',
      kind: 'text',
      isPerPlayer: false,
      playerAccess: 'read',
      spectatorAccess: 'hidden',
      target: 'all',
      slots: [],
    },
    issues: {},
    index: 1,
    count: 5,
    onChange: fn(),
    onMove: fn(),
  },
} satisfies Meta<typeof ChannelSettings>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = {
  name: 'スマホ',
  args: { layout: 'sheet' },
  globals: mobile,
};
export const PerPlayer: Story = {
  name: 'PLの数だけ作る',
  args: {
    channel: {
      name: '個別',
      kind: 'text',
      isPerPlayer: true,
      playerAccess: 'write',
      spectatorAccess: 'hidden',
      target: 'all',
      slots: [],
    },
  },
};
export const Slots = {
  name: '特定のPC',
  args: {
    channel: {
      name: '密談',
      kind: 'voice',
      isPerPlayer: false,
      playerAccess: 'write',
      spectatorAccess: 'hidden',
      target: 'slots',
      slots: [1, 2],
    },
  },
} satisfies Story;
export const SlotsMobile: Story = {
  name: '特定のPC（スマホ）',
  args: { ...Slots.args, layout: 'sheet' },
  globals: mobile,
};
export const HasIssue: Story = {
  name: '要修正',
  args: {
    channel: {
      name: '',
      kind: 'text',
      isPerPlayer: false,
      playerAccess: 'write',
      spectatorAccess: 'hidden',
      target: 'slots',
      slots: [],
    },
    issues: {
      name: '名前を入力してください',
      slots: 'PCを1つ以上選んでください',
    },
  },
};
export const First: Story = { name: '先頭', args: { index: 0 } };
