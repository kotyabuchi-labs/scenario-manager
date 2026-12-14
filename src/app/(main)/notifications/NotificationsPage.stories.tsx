import { useState } from 'react';

import { PageStoryFrame } from '../../../../.storybook/components/PageStoryFrame';
import {
  groupedNotifications,
  manyNotifications,
  notificationExamples,
  notificationNow,
} from './__mocks__/notificationMocks';
import { NotificationsContent } from './_components/NotificationsContent';
import { NotificationsLoginRequired } from './_components/NotificationsLoginRequired';
import NotificationsError from './error';
import NotificationsLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

// 種類ごとの例（すべて未読）と、日ごとのまとまりの例（1件だけ未読）
const notifications = [
  ...Object.values(notificationExamples),
  ...groupedNotifications,
];

const meta = {
  title: 'Pages/Notifications/一覧',
  component: NotificationsContent,
  args: { notifications, now: notificationNow },
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/notifications' } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story, { parameters }) => (
      <PageStoryFrame {...(parameters.isGuest === true ? { user: null } : {})}>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof NotificationsContent>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };

export const AllRead: Story = {
  name: '未読0件',
  args: {
    notifications: notifications.map((item) => ({ ...item, is_read: true })),
  },
};

export const NoNotifications: Story = {
  name: '通知0件',
  args: { notifications: [] },
};

export const Many: Story = {
  name: '31件（もっと見る）',
  args: { notifications: manyNotifications },
};
export const ManyMobile: Story = {
  ...Many,
  name: '31件（もっと見る）（スマホ）',
  globals: mobile,
};

export const Loading: Story = {
  name: '読み込み中',
  render: () => <NotificationsLoading />,
};
export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: mobile,
};

/** 再試行を押した回数を data-reset-count に出し、reset が呼ばれたことを確かめられるようにする。 */
const ErrorWithResetCount = () => {
  const [resets, setResets] = useState(0);
  return (
    <div data-reset-count={resets}>
      <NotificationsError
        error={new Error('Storybookでエラー画面を表示するためのデータ')}
        reset={() => setResets((count) => count + 1)}
      />
    </div>
  );
};

export const Failed: Story = {
  name: 'エラー',
  render: () => <ErrorWithResetCount />,
};
export const FailedMobile: Story = {
  ...Failed,
  name: 'エラー（スマホ）',
  globals: mobile,
};

export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
  render: () => <NotificationsLoginRequired />,
};
export const GuestMobile: Story = {
  ...Guest,
  name: '未ログイン（スマホ）',
  globals: mobile,
};
