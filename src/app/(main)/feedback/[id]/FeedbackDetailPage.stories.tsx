import { RetryRecovers } from '../../../../../.storybook/components/RetryRecovers';
import { FeedbackStoryFrame } from '../__mocks__/FeedbackStoryFrame';
import {
  hiddenModerationInfo,
  mockComments,
  mockDuplicateFeedback,
  mockFeedbackContext,
  mockFeedbackDetail,
  mockFeedbackDetailWithScreenshot,
  mockFeedbackElement,
} from '../__mocks__/feedbackDetailMocks';
import {
  authorFeedback,
  feedbackCounts,
  feedbackViewerId,
  fetchFeedbacksFailingOnce,
  fetchStoryFeedbacks,
  resetFeedbacksFailingOnce,
} from '../__mocks__/feedbackMocks';
import { FeedbackBrowse } from '../_components/FeedbackBrowse';
import { FeedbackDetail } from './_components/FeedbackDetail';
import { FeedbackDetailSkeleton } from './_components/FeedbackDetailSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細',
  component: FeedbackDetail,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/feedback/${mockFeedbackDetail.feedbackId}` },
    },
  },
  args: {
    feedback: { ...mockFeedbackDetail, mergedFeedbacks: [] },
    isAuthor: false,
    isModerator: false,
    isLoggedIn: true,
    listQuery: '',
  },
  decorators: [
    (Story, { args, parameters }) => (
      <FeedbackStoryFrame
        searchParams={args.listQuery}
        user={{
          userId: feedbackViewerId,
          userName: 'gm_taro',
          discordId: '100000000',
          nickname: args.isModerator ? '運営' : 'GM太郎',
          avatar: '/storybook/avatar-haruka.jpg',
          role: args.isModerator ? 'MODERATOR' : 'MEMBER',
        }}
        list={
          <FeedbackBrowse
            viewerId={feedbackViewerId}
            isModerator={args.isModerator}
            counts={feedbackCounts}
            fetcher={
              typeof parameters.listFetcher === 'function'
                ? parameters.listFetcher
                : fetchStoryFeedbacks
            }
          />
        }
      >
        <Story />
      </FeedbackStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof FeedbackDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AsAuthor: Story = {
  name: '作者',
  args: {
    isAuthor: true,
    feedback: {
      ...authorFeedback,
      ...hiddenModerationInfo,
      comments: mockComments.slice(0, 1).map((comment) => ({
        ...comment,
        feedbackId: authorFeedback.feedbackId,
      })),
      updatedAt: authorFeedback.createdAt,
      statusHistory: [],
      mergedFeedbacks: [],
      element: null,
    },
  },
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/feedback/${authorFeedback.feedbackId}` },
    },
  },
};

export const AsUser: Story = { name: '他の人' };

export const WithScreenshot: Story = {
  name: 'スクリーンショットあり',
  args: { feedback: mockFeedbackDetailWithScreenshot },
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: `/feedback/${mockFeedbackDetailWithScreenshot.feedbackId}`,
      },
    },
  },
};

export const PlannedWithHistory: Story = {
  name: '対応予定（履歴あり）',
  args: {
    feedback: { ...mockFeedbackDetail, mergedFeedbacks: [] },
  },
};

export const WontFix: Story = {
  name: '対応しない',
  args: {
    feedback: {
      ...mockFeedbackDetail,
      status: 'WONT_FIX',
      statusHistory: [
        { status: 'WONT_FIX', changedAt: mockFeedbackDetail.updatedAt },
      ],
      mergedFeedbacks: [],
    },
  },
};

export const Duplicate: Story = {
  name: '重複',
  args: {
    feedback: {
      ...mockFeedbackDetail,
      ...mockDuplicateFeedback,
      description: '夜間に画面を開いたときのまぶしさを軽減したいです。',
      commentCount: 0,
      comments: [],
      statusHistory: [
        { status: 'DUPLICATE', changedAt: mockFeedbackDetail.updatedAt },
      ],
      mergedIntoId: mockFeedbackDetail.feedbackId,
      mergedFeedbacks: [],
    },
  },
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/feedback/${mockDuplicateFeedback.feedbackId}` },
    },
  },
};

export const AsModerator: Story = {
  name: '運営（管理者設定）',
  args: {
    isModerator: true,
    feedback: {
      ...mockFeedbackDetail,
      ...mockFeedbackContext,
      element: mockFeedbackElement,
      mergedFeedbacks: [],
      adminNote: '次のアップデートで対応予定です。',
    },
  },
};

export const MergedFeedback: Story = {
  name: '統合あり',
  args: { feedback: mockFeedbackDetail },
};

export const NoComments: Story = {
  name: 'コメントなし',
  args: {
    feedback: {
      ...mockFeedbackDetail,
      commentCount: 0,
      comments: [],
      mergedFeedbacks: [],
    },
  },
};

export const ListRecoversOnRetry: Story = {
  name: '一覧の取得失敗から再試行',
  parameters: { listFetcher: fetchFeedbacksFailingOnce },
  beforeEach: resetFeedbacksFailingOnce,
};

const mobileGlobals = {
  viewport: { value: 'smartphone390', isRotated: false },
};

export const PartsLoadError: Story = {
  name: '一部の取得失敗から再試行',
  args: { feedback: mockFeedbackDetail },
  render: (args) => (
    <RetryRecovers
      failed={
        <FeedbackDetail
          {...args}
          feedback={{
            ...args.feedback,
            comments: null,
            hasVoted: null,
            mergedFeedbacks: null,
          }}
        />
      }
      recovered={<FeedbackDetail {...args} />}
    />
  ),
};

export const PartsLoadErrorMobile: Story = {
  ...PartsLoadError,
  name: '一部の取得失敗から再試行（スマホ）',
  globals: mobileGlobals,
};

export const Mobile: Story = { name: 'スマホ', globals: mobileGlobals };

export const Loading: Story = {
  ...AsAuthor,
  name: '読み込み中',
  render: () => <FeedbackDetailSkeleton />,
};

export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: mobileGlobals,
};
