import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../../.storybook/components/PageStoryFrame';
import { exampleDeletions } from './__mocks__/deletionMocks';
import { FeedbackDeletions } from './_components/FeedbackDeletions';
import FeedbackDeletionsError from './error';
import FeedbackDeletionsLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/削除の記録',
  component: FeedbackDeletions,
  args: { deletions: exampleDeletions },
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/feedback/deletions' },
    },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame
        user={{ ...pageStoryUser, nickname: '運営', role: 'MODERATOR' }}
      >
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof FeedbackDeletions>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const Mobile: Story = { name: 'スマホ', globals: mobile };
export const Empty: Story = { name: '空', args: { deletions: [] } };
export const Loading: Story = {
  name: '読み込み中',
  render: () => <FeedbackDeletionsLoading />,
};
export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: mobile,
};
export const Failed: Story = {
  name: '取得失敗',
  render: () => <FeedbackDeletionsError error={null} retry={() => undefined} />,
};
export const FailedMobile: Story = {
  ...Failed,
  name: '取得失敗（スマホ）',
  globals: mobile,
};
