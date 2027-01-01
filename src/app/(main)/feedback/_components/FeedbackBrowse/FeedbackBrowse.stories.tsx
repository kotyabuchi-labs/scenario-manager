import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { expect, within } from 'storybook/test';

import {
  feedbackCounts,
  feedbackViewerId,
  fetchStoryFeedbacks,
} from '../../__mocks__/feedbackMocks';
import { FeedbackShell } from '../FeedbackShell';
import { FeedbackBrowse } from './FeedbackBrowse';

import type { Meta, StoryObj } from '@storybook/react';
import type { FeedbackSearchResponse } from '../../interface';

const meta = {
  title: 'Pages/Feedback/一覧/Components/FeedbackBrowse',
  component: FeedbackBrowse,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/feedback' } },
  },
  args: {
    viewerId: feedbackViewerId,
    counts: feedbackCounts,
    isModerator: false,
    fetcher: fetchStoryFeedbacks,
  },
  decorators: [
    (Story) => (
      <NuqsTestingAdapter hasMemory>
        <FeedbackShell list={<Story />} />
      </NuqsTestingAdapter>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof FeedbackBrowse>;

export default meta;
type Story = StoryObj<typeof meta>;

const fetchEmpty: typeof fetch = async () =>
  Response.json({
    feedbacks: [],
    totalCount: 0,
    userId: feedbackViewerId,
  } satisfies FeedbackSearchResponse);

export const Default: Story = { name: '既定' };
export const Moderator: Story = { name: '運営', args: { isModerator: true } };
export const Empty: Story = {
  name: '空',
  args: { fetcher: fetchEmpty },
};
export const FirstUse: Story = {
  name: '投稿なし',
  args: {
    counts: {
      byCategory: { BUG: 0, FEATURE: 0, UI_UX: 0, OTHER: 0 },
      byStatus: {
        NEW: 0,
        TRIAGED: 0,
        PLANNED: 0,
        IN_PROGRESS: 0,
        DONE: 0,
        WONT_FIX: 0,
        DUPLICATE: 0,
      },
      total: 0,
    },
    fetcher: fetchEmpty,
  },
};
export const Loading: Story = {
  name: '読み込み中',
  args: { fetcher: () => new Promise<Response>(() => {}) },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('status', {
        name: 'フィードバックを読み込み中',
      }),
    ).toBeVisible();
  },
};
export const Failed: Story = {
  name: '失敗',
  args: { fetcher: async () => new Response(null, { status: 500 }) },
};
