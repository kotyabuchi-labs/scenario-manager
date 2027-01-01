import { createRef } from 'react';
import { fn } from 'storybook/test';

import { cocTemplate } from '../__mocks__/templates';
import { ChannelList } from './ChannelList';
import { findTemplateIssues } from './templateIssues';

import { NEW_CHANNEL } from '@/lib/channelTemplates/presets';

import type { Meta, StoryObj } from '@storybook/react';

const { channels } = cocTemplate;

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelList',
  component: ChannelList,
  args: {
    ids: channels.map((_, index) => `channel-${index}`),
    channels,
    selectedIndex: 0,
    isSettingsOpen: false,
    listRef: createRef(),
    selectedRef: createRef(),
    announcement: '',
    issues: findTemplateIssues(cocTemplate),
    addChannel: fn(),
    removeChannel: fn(),
    moveChannel: fn(),
    onSelect: fn(),
  },
} satisfies Meta<typeof ChannelList>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };
export const Editing: Story = {
  name: '設定を開いている',
  args: { selectedIndex: 1, isSettingsOpen: true },
};

const single = channels.slice(0, 1);
export const Single: Story = {
  name: '1つだけ',
  args: { ids: ['channel-0'], channels: single },
};

const tooMany = Array.from({ length: 4 }, (_, index) => ({
  ...NEW_CHANNEL,
  name: `個別${index + 1}`,
  isPerPlayer: true,
}));
export const TooMany: Story = {
  name: '作られる数が多すぎる',
  args: {
    ids: tooMany.map(({ name }) => name),
    channels: tooMany,
    issues: findTemplateIssues({ name: '多い構成', channels: tooMany }),
  },
};
