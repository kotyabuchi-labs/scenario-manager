import { pageStoryUser } from '../../../../.storybook/components/PageStoryFrame';
import {
  pagedRecruitmentFetcher,
  RecruitmentsStoryFrame,
  recoveringRecruitmentFetcher,
  recruitmentDetailPath,
  recruitmentFiltersQuery,
  recruitmentListArgs,
  resetRecoveringRecruitmentFetcher,
} from './__mocks__/RecruitmentsStoryFrame';
import { RecruitmentBrowse } from './_components/RecruitmentBrowse';
import {
  Empty as EmptyContent,
  Failed as FailedContent,
  Loading as LoadingContent,
} from './_components/RecruitmentBrowse/RecruitmentBrowse.stories';
import { RecruitmentDetailContent } from './[id]/_components/RecruitmentDetailContent';
import detailStories from './[id]/_components/RecruitmentDetailContent/RecruitmentDetailContent.stories';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/一覧',
  component: RecruitmentBrowse,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/recruitments' } },
  },
  args: { ...recruitmentListArgs, viewerId: null },
  decorators: [
    (Story, { args, parameters }) => (
      <RecruitmentsStoryFrame
        user={
          args.viewerId ? { ...pageStoryUser, userId: args.viewerId } : null
        }
        searchParams={parameters.searchParams ?? ''}
        list={<Story />}
      >
        {parameters.showDetail === true ? (
          <RecruitmentDetailContent
            {...detailStories.args}
            currentUserId={args.viewerId ?? null}
          />
        ) : null}
      </RecruitmentsStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof RecruitmentBrowse>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const WithActiveFilters: Story = {
  name: '条件あり',
  parameters: { searchParams: recruitmentFiltersQuery },
};
export const DetailOpen: Story = {
  name: '詳細を開いた状態',
  parameters: {
    showDetail: true,
    nextjs: { navigation: { pathname: recruitmentDetailPath } },
  },
};
export const SignedIn: Story = {
  name: 'ログイン済み',
  args: { viewerId: pageStoryUser.userId },
};
export const Empty: Story = { ...EmptyContent, name: '空' };
export const Loading: Story = { ...LoadingContent, name: '読み込み中' };
export const Failed: Story = { ...FailedContent, name: '取得失敗' };
export const HasMore: Story = {
  name: '続きあり',
  args: { fetcher: pagedRecruitmentFetcher },
};
export const RetryRecovers: Story = {
  name: '取得失敗から再試行',
  args: { fetcher: recoveringRecruitmentFetcher },
  beforeEach: resetRecoveringRecruitmentFetcher,
};
