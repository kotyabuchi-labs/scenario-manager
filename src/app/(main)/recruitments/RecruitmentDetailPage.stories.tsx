import { fn } from 'storybook/test';

import { pageStoryUser } from '../../../../.storybook/components/PageStoryFrame';
import {
  pagedRecruitmentFetcher,
  RecruitmentsStoryFrame,
  recoveringRecruitmentFetcher,
  recruitmentDetailPath,
  recruitmentListArgs,
  resetRecoveringRecruitmentFetcher,
} from './__mocks__/RecruitmentsStoryFrame';
import { RecruitmentBrowse } from './_components/RecruitmentBrowse';
import {
  RecruitmentDetailContent,
  type RecruitmentDetailContentProps,
} from './[id]/_components/RecruitmentDetailContent';
import detailStories from './[id]/_components/RecruitmentDetailContent/RecruitmentDetailContent.stories';
import { RecruitmentDetailSkeleton } from './[id]/_components/RecruitmentDetailSkeleton';
import ErrorPage from './error';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/詳細',
  component: RecruitmentDetailContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: recruitmentDetailPath },
    },
  },
  args: detailStories.args,
  decorators: [
    (Story, { args, parameters }) => (
      <RecruitmentsStoryFrame
        user={
          args.currentUserId
            ? { ...pageStoryUser, userId: args.currentUserId }
            : null
        }
        list={
          <RecruitmentBrowse
            {...recruitmentListArgs}
            fetcher={parameters.listFetcher ?? recruitmentListArgs.fetcher}
            viewerId={args.currentUserId}
          />
        }
      >
        <Story />
      </RecruitmentsStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof RecruitmentDetailContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const Guest: Story = {
  name: '未ログイン',
  args: { currentUserId: null },
};
export const Pending: Story = {
  name: '申請中',
  args: { participantStatus: 'PENDING' },
};
export const CancelFailure: Story = {
  name: '取り消しの失敗',
  args: {
    participantStatus: 'PENDING',
    onCancel: fn<RecruitmentDetailContentProps['onCancel']>(async () =>
      err({ message: '参加申請を取り消せませんでした' }),
    ),
  },
};
export const MultipleDates: Story = {
  name: '複数日程',
  args: {
    session: {
      ...detailStories.args.session,
      scheduleDate: '2026-11-08T20:00:00+09:00',
      scheduleTimeBlocks: [
        {
          gameScheduleTimeBlockId: 'date-1',
          startAt: '2026-11-08T11:00:00Z',
          endAt: '2026-11-08T14:00:00Z',
        },
        {
          gameScheduleTimeBlockId: 'date-2',
          startAt: '2026-11-10T11:00:00Z',
          endAt: '2026-11-10T14:00:00Z',
        },
      ],
    },
  },
};
export const ListHasMore: Story = {
  name: '縮めた一覧の続きあり',
  parameters: { listFetcher: pagedRecruitmentFetcher },
};
export const ListRetryRecovers: Story = {
  name: '縮めた一覧の取得失敗から再試行',
  parameters: { listFetcher: recoveringRecruitmentFetcher },
  beforeEach: resetRecoveringRecruitmentFetcher,
};
export const Loading: Story = {
  name: '読み込み中',
  render: () => <RecruitmentDetailSkeleton />,
};
export const LoadingMobile: Story = {
  name: '読み込み中（スマホ）',
  ...Loading,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const Failed: Story = {
  name: '取得失敗',
  render: () => (
    <ErrorPage
      error={new Error('募集を取得できませんでした')}
      retry={() => {}}
    />
  ),
};
