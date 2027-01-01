import { FeedbackStoryFrame } from './__mocks__/FeedbackStoryFrame';
import {
  feedbackCounts,
  feedbackViewerId,
  fetchFeedbacksFailingOnce,
  fetchStoryFeedbacks,
  resetFeedbacksFailingOnce,
} from './__mocks__/feedbackMocks';
import { FeedbackBrowse } from './_components/FeedbackBrowse';
import {
  Empty as EmptyContent,
  Failed as FailedContent,
  FirstUse as FirstUseContent,
  Loading as LoadingContent,
} from './_components/FeedbackBrowse/FeedbackBrowse.stories';
import { FeedbackBrowseLoginRequired } from './_components/FeedbackBrowseLoginRequired';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/一覧',
  component: FeedbackBrowse,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/feedback' } },
  },
  args: {
    viewerId: feedbackViewerId,
    isModerator: false,
    counts: feedbackCounts,
    fetcher: fetchStoryFeedbacks,
  },
  decorators: [
    (Story, { parameters }) => (
      <FeedbackStoryFrame
        {...(parameters.isGuest === true ? { user: null } : {})}
        searchParams={
          typeof parameters.searchParams === 'string'
            ? parameters.searchParams
            : ''
        }
        list={<Story />}
      />
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof FeedbackBrowse>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Moderator: Story = { name: '運営', args: { isModerator: true } };
export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
  render: () => <FeedbackBrowseLoginRequired />,
};
export const WithActiveFilters: Story = {
  name: '条件あり',
  parameters: { searchParams: '?category=FEATURE&mine=true&sort=newest' },
};
export const Empty: Story = { ...EmptyContent, name: '空' };
export const FirstUse: Story = { ...FirstUseContent, name: '初めての利用' };
export const Loading: Story = { ...LoadingContent, name: '読み込み中' };
export const Failed: Story = { ...FailedContent, name: '取得失敗' };
export const RecoversOnRetry: Story = {
  name: '取得失敗から再試行',
  args: { fetcher: fetchFeedbacksFailingOnce },
  beforeEach: resetFeedbacksFailingOnce,
};
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const ModeratorMobile: Story = {
  ...Moderator,
  name: '運営（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
