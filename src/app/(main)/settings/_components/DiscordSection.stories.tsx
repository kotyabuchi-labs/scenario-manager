import { appSettingsArgs } from '../__mocks__/settings';
import { DiscordSection } from './DiscordSection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/DiscordSection',
  component: DiscordSection,
  args: {
    isLinkStarting: false,
    discordDmEnabled: true,
    discordDmOptOuts: appSettingsArgs.discordDmOptOuts,
    channelTemplateCount: appSettingsArgs.channelTemplateCount,
    discord: appSettingsArgs.loginMethods.discord,
    linkResult: null,
    onLink: () => {},
  },
} satisfies Meta<typeof DiscordSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };

export const LongAccountName: Story = {
  name: '長い表示名（スマホ）',
  args: {
    discord: { accountName: '週末はだいたい卓を囲んでいるあかね（夜型）' },
  },
  globals: mobile,
};

export const Unlinked: Story = {
  name: '未連携',
  args: { discord: null, discordDmEnabled: false },
};

export const LinkFailed: Story = {
  name: '連携失敗',
  args: {
    ...Unlinked.args,
    linkResult: { provider: 'discord', section: 'discord', status: 'failed' },
  },
};

export const LinkConflictMobile: Story = {
  name: '別の登録で使われている（スマホ）',
  args: {
    ...Unlinked.args,
    linkResult: {
      provider: 'discord',
      section: 'discord',
      status: 'conflict',
    },
  },
  globals: mobile,
};
