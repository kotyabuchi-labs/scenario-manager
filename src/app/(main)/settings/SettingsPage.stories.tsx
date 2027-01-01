import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../.storybook/components/PageStoryFrame';
import { appSettingsArgs } from './__mocks__/settings';
import { AppSettings } from './_components/AppSettings';
import SettingsLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定',
  component: AppSettings,
  args: appSettingsArgs,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/settings' } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame user={pageStoryUser}>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof AppSettings>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };

export const DmOn: Story = {
  name: 'DM通知オン',
  args: {
    discordDmEnabled: true,
    discordDmOptOuts: ['SESSION_HOUR_BEFORE'],
  },
};
export const DmOnMobile: Story = {
  ...DmOn,
  name: 'DM通知オン（スマホ）',
  globals: mobile,
};

export const DiscordUnlinked: Story = {
  name: 'Discord未連携',
  args: {
    loginMethods: { ...appSettingsArgs.loginMethods, discord: null },
  },
};
export const DiscordUnlinkedMobile: Story = {
  ...DiscordUnlinked,
  name: 'Discord未連携（スマホ）',
  globals: mobile,
};

export const GoogleUnlinked: Story = {
  name: 'Google未連携',
  args: {
    loginMethods: { ...appSettingsArgs.loginMethods, google: null },
  },
};
export const GoogleUnlinkedMobile: Story = {
  ...GoogleUnlinked,
  name: 'Google未連携（スマホ）',
  globals: mobile,
};

export const Loading: Story = {
  name: '読み込み中',
  render: () => <SettingsLoading />,
};
export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: mobile,
};
