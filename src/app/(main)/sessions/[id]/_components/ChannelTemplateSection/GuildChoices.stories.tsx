import { fn } from 'storybook/test';

import { mockChannelGuilds } from '../../__mocks__/channelTemplateMocks';
import { GuildChoices } from './GuildChoices';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/GuildChoices',
  component: GuildChoices,
  args: {
    guilds: mockChannelGuilds.guilds,
    botInvite: mockChannelGuilds.botInvite,
    selectedId: null,
    onSelect: fn(),
    isLocked: false,
    isReloading: false,
    onReload: fn(),
  },
} satisfies Meta<typeof GuildChoices>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Selected: Story = {
  name: '選んだとき',
  args: { selectedId: mockChannelGuilds.guilds[0]?.guildId ?? null },
};

export const Locked: Story = {
  name: '作成している途中',
  args: { ...Selected.args, isLocked: true },
};

export const LongName: Story = {
  name: '長い名前',
  args: {
    guilds: mockChannelGuilds.guilds.map((guild) => ({
      ...guild,
      guildName: `${guild.guildName}と、${'週末に集まって長いシナリオを遊ぶ人たちの'.repeat(4)}会`,
    })),
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
