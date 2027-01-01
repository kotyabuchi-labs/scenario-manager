import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../.storybook/components/PageStoryFrame';
import {
  mockPushClient,
  PUSH_USER_AGENTS,
} from '../../../../.storybook/mocks/pushClient';
import { appSettingsArgs } from './__mocks__/settings';
import { AppSettings } from './_components/AppSettings';
import SettingsLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定',
  component: AppSettings,
  args: appSettingsArgs,
  beforeEach: () => mockPushClient().restore,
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

export const PushOn: Story = {
  name: 'プッシュ通知オン',
  args: { isPushRegistered: true },
  beforeEach: () =>
    mockPushClient({ permission: 'granted', isSubscribed: true }).restore,
};
export const PushOnMobile: Story = {
  ...PushOn,
  name: 'プッシュ通知オン（スマホ）',
  globals: mobile,
  beforeEach: () =>
    mockPushClient({
      permission: 'granted',
      isSubscribed: true,
      userAgent: PUSH_USER_AGENTS.android,
    }).restore,
};

export const PushBlocked: Story = {
  name: 'プッシュ通知がブロック中',
  beforeEach: () => mockPushClient({ permission: 'denied' }).restore,
};
export const PushBlockedMobile: Story = {
  ...PushBlocked,
  name: 'プッシュ通知がブロック中（スマホ）',
  globals: mobile,
  beforeEach: () =>
    mockPushClient({
      permission: 'denied',
      userAgent: PUSH_USER_AGENTS.android,
    }).restore,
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
