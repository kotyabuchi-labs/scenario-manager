import { fn } from 'storybook/test';

import { mockChannelGuilds } from '../../__mocks__/channelTemplateMocks';
import { BotSetupSteps } from './BotSetupSteps';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/BotSetupSteps',
  component: BotSetupSteps,
  args: {
    botInvite: mockChannelGuilds.botInvite,
    isOnlyChoice: true,
    isReloading: false,
    onReload: fn(),
  },
} satisfies Meta<typeof BotSetupSteps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithOtherGuilds: Story = {
  name: 'ほかに選べるサーバーがある',
  args: { isOnlyChoice: false },
};

export const Reloading: Story = {
  name: '再読み込み中',
  args: { isReloading: true },
};
