import { startTransition, useRef, useState } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useRouter } from 'next/navigation';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import { waitForMockAction } from '../../../../../.storybook/mocks/actionDelay';
import HomeLoading from '../loading';
import {
  mockActivities,
  mockCalendarDates,
  mockHomeDate,
  mockNewScenarios,
  mockNextSession,
  mockTodos,
  mockUpcomingSessions,
} from './_mocks';
import { HomeDashboard } from './HomeDashboard';
import { HomeGuest } from './HomeGuest';
import { HomeUnavailable } from './HomeUnavailable';

import type { Meta, StoryObj } from '@storybook/react';

type RetryRecoversProps = {
  failed: React.ReactNode;
  recovered: React.ReactNode;
};

/** 「再試行」の1回目はもう一度失敗し、2回目でサーバーから取り直せた画面に変わる。 */
const RetryRecovers = ({ failed, recovered }: RetryRecoversProps) => {
  const router = useRouter();
  const hasRetried = useRef(false);
  const [isRecovered, setIsRecovered] = useState(false);

  const refresh = () => {
    if (hasRetried.current) {
      setIsRecovered(true);
      return;
    }
    hasRetried.current = true;
    startTransition(() => waitForMockAction());
  };

  return (
    <AppRouterContext value={{ ...router, refresh }}>
      {isRecovered ? recovered : failed}
    </AppRouterContext>
  );
};

const meta = {
  title: 'Pages/Home/ホーム',
  component: HomeDashboard,
  tags: ['autodocs'],
  decorators: [
    (Story, { args, parameters }) => (
      <PageStoryFrame
        user={
          parameters.homeGuest
            ? null
            : { ...pageStoryUser, nickname: args.userName }
        }
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/home' } },
  },
  args: {
    userName: 'たろう',
    today: mockHomeDate,
    todayLabel: '3月8日（日）',
    todos: mockTodos,
    upcoming: { sessions: mockUpcomingSessions, totalCount: 6, hasMore: false },
    nextSession: mockNextSession,
    scenarios: mockNewScenarios,
    activities: mockActivities,
    calendarDates: mockCalendarDates,
  },
} satisfies Meta<typeof HomeDashboard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: 'ログイン済み',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
};

export const Guest: Story = {
  name: 'ゲスト',
  parameters: { homeGuest: true },
  render: () => <HomeGuest />,
};

export const Empty: Story = {
  name: '予定なし',
  args: {
    todos: [],
    upcoming: { sessions: [], totalCount: 0, hasMore: false },
    nextSession: null,
    calendarDates: [],
  },
};

export const TodoLoadError: Story = {
  name: 'あなたの番のみ読み込み失敗',
  args: { todos: null },
};

export const ActivityLoadError: Story = {
  name: 'アクティビティのみ読み込み失敗',
  args: { activities: null },
};

export const AllSectionsLoadError: Story = {
  name: 'すべての区画の読み込み失敗',
  args: {
    todos: null,
    upcoming: null,
    nextSession: 'unavailable',
    scenarios: null,
    activities: null,
    calendarDates: null,
  },
  render: (args) => (
    <RetryRecovers
      failed={<HomeDashboard {...args} />}
      recovered={<HomeDashboard {...meta.args} />}
    />
  ),
};

export const AllSectionsLoadErrorMobile: Story = {
  ...AllSectionsLoadError,
  name: 'すべての区画の読み込み失敗（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Medium: Story = {
  name: '幅1280px',
  parameters: {
    viewport: {
      options: {
        home1280: {
          name: 'PC 1280 × 800',
          styles: { width: '1280px', height: '800px' },
          type: 'desktop',
        },
      },
    },
  },
  globals: { viewport: { value: 'home1280', isRotated: false } },
};

export const Unavailable: Story = {
  name: 'ホームの取得失敗',
  render: (args) => (
    <RetryRecovers
      failed={<HomeUnavailable />}
      recovered={<HomeDashboard {...args} />}
    />
  ),
};

export const Loading: Story = {
  name: '読み込み中',
  render: () => <HomeLoading />,
};

export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
