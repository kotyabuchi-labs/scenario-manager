import { expect, mocked } from 'storybook/test';

import {
  mockPushClient,
  PUSH_USER_AGENTS,
} from '../../../../../.storybook/mocks/pushClient';
import { disablePush, enablePush } from '../pushActions';
import { PushSection } from './PushSection';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { NotificationKind } from './notificationKinds';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/PushSection',
  component: PushSection,
  args: { isPushRegistered: false, pushOptOuts: [] as NotificationKind[] },
  beforeEach: () => mockPushClient().restore,
} satisfies Meta<typeof PushSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

/** 使っているブラウザの状態を、Story のあいだだけ差し替える。 */
const withClient = (options: Parameters<typeof mockPushClient>[0]) => () =>
  mockPushClient(options).restore;

const toggle: NonNullable<Story['play']> = async ({ canvas, userEvent }) => {
  const pushSwitch = canvas.getByRole('switch', { name: 'プッシュ通知' });
  await expect(pushSwitch).toBeEnabled();
  await userEvent.click(pushSwitch);
};

export const Default: Story = { name: '既定' };

export const On: Story = {
  name: 'オン',
  args: { isPushRegistered: true },
  beforeEach: withClient({ permission: 'granted', isSubscribed: true }),
};

export const Asking: Story = {
  name: '許可待ち',
  beforeEach: withClient({ requestPermission: () => new Promise(() => {}) }),
  play: async (context) => {
    await toggle(context);
    await expect(await context.canvas.findByText('許可待ち')).toBeVisible();
  },
};

export const Saving: Story = {
  name: '保存中',
  beforeEach: () => {
    mocked(enablePush).mockReturnValue(new Promise(() => {}));
    return mockPushClient({ permission: 'granted' }).restore;
  },
  play: async (context) => {
    await toggle(context);
    await expect(
      context.canvas.getByRole('switch', { name: 'プッシュ通知' }),
    ).toBeChecked();
  },
};

export const Blocked: Story = {
  name: 'ブロック中',
  beforeEach: withClient({ permission: 'denied' }),
};

export const BlockedSafari: Story = {
  name: 'ブロック中（Safari）',
  beforeEach: withClient({
    permission: 'denied',
    userAgent: PUSH_USER_AGENTS.macSafari,
  }),
};

export const BlockedAndroid: Story = {
  name: 'ブロック中の Android（スマホ）',
  globals: mobile,
  beforeEach: withClient({
    permission: 'denied',
    userAgent: PUSH_USER_AGENTS.android,
  }),
};

export const BlockedIphone: Story = {
  name: 'ブロック中の iPhone（スマホ）',
  globals: mobile,
  beforeEach: withClient({
    permission: 'denied',
    userAgent: PUSH_USER_AGENTS.iphone,
    isStandalone: true,
  }),
};

export const NotAdded: Story = {
  name: 'ホーム画面に追加する前の iPhone（スマホ）',
  globals: mobile,
  beforeEach: withClient({
    permission: null,
    userAgent: PUSH_USER_AGENTS.iphone,
  }),
};

export const Unsupported: Story = {
  name: '非対応',
  beforeEach: withClient({ permission: null }),
};

export const EnableFailed: Story = {
  name: 'オンにできない',
  beforeEach: () => {
    mocked(enablePush).mockResolvedValue(err({ message: '' }));
    return mockPushClient({ permission: 'granted' }).restore;
  },
  play: async (context) => {
    await toggle(context);
    await expect(
      await context.canvas.findByText('プッシュ通知をオンにできませんでした'),
    ).toBeVisible();
  },
};

export const DisableFailed: Story = {
  name: 'オフにできない',
  args: { isPushRegistered: true },
  beforeEach: () => {
    mocked(disablePush).mockResolvedValue(err({ message: '' }));
    return mockPushClient({ permission: 'granted', isSubscribed: true })
      .restore;
  },
  play: async (context) => {
    await toggle(context);
    await expect(
      await context.canvas.findByText('プッシュ通知をオフにできませんでした'),
    ).toBeVisible();
  },
};
