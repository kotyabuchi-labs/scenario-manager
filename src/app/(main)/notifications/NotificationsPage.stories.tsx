import { useState } from 'react';
import { mocked } from 'storybook/test';

import { PageStoryFrame } from '../../../../.storybook/components/PageStoryFrame';
import {
  groupedNotifications,
  manyNotifications,
  notificationExamples,
  notificationNow,
} from './__mocks__/notificationMocks';
import { NotificationsContent } from './_components/NotificationsContent';
import { NotificationsLoginRequired } from './_components/NotificationsLoginRequired';
import { markNotificationReadAction } from './actions';
import NotificationsError from './error';
import NotificationsLoading from './loading';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

// 種類ごとの例（すべて未読）と、日ごとのまとまりの例（1件だけ未読）。
// 種類ごとの例は同じ ID を共有しているので、一覧の key が重ならないように振り直す
const notifications = [
  ...Object.values(notificationExamples).map((item, index) => ({
    ...item,
    notification_id: `00000000-0000-4000-8000-2${String(index).padStart(11, '0')}`,
  })),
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
      <PageStoryFrame
        {...(parameters.isGuest === true ? { user: null } : {})}
        {...(typeof parameters.searchParams === 'string'
          ? { searchParams: parameters.searchParams }
          : {})}
      >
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
  // 31件はすべて既読なので、「すべて」を選んだ状態で開く
  parameters: { searchParams: '?view=all' },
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

/** 再試行を押した回数を data-retry-count に出し、retry が呼ばれたことを確かめられるようにする。 */
const ErrorWithRetryCount = () => {
  const [retries, setRetries] = useState(0);
  return (
    <div data-retry-count={retries}>
      <NotificationsError
        error={new Error('Storybookでエラー画面を表示するためのデータ')}
        retry={() => setRetries((count) => count + 1)}
      />
    </div>
  );
};

export const MarkReadFailed: Story = {
  name: '既読にできない',
  beforeEach: () => {
    mocked(markNotificationReadAction).mockResolvedValue(
      err({ message: '既読にできませんでした' }),
    );
  },
};
export const MarkReadFailedMobile: Story = {
  ...MarkReadFailed,
  name: '既読にできない（スマホ）',
  globals: mobile,
};

export const Failed: Story = {
  name: 'エラー',
  render: () => <ErrorWithRetryCount />,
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
