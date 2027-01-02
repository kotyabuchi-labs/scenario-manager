import { pageStoryUser } from '../../../../../../.storybook/components/PageStoryFrame';
import { SessionBrowseStoryFrame } from '../../__mocks__/SessionBrowseStoryFrame';
import { HistoryBrowse } from '../_components/HistoryBrowse';
import {
  endedSessionViewerId,
  endedSessionViews,
  fetchEndedSessionHistory,
} from './__mocks__/endedSessionView';
import { EndedSessionDetailContent } from './_components/EndedSessionDetailContent';
import { EndedSessionDetailSkeleton } from './_components/EndedSessionDetailSkeleton';

import type { Meta, StoryObj } from '@storybook/react';
import type { EndedSessionView } from './interface';

const detailParameters = ({ gameSessionId }: EndedSessionView) => ({
  nextjs: {
    appDirectory: true,
    navigation: { pathname: `/sessions/history/${gameSessionId}` },
  },
});

const viewer = {
  ...pageStoryUser,
  userId: endedSessionViewerId,
  nickname: 'あかね',
  avatar: null,
};

const meta = {
  title: 'Pages/Sessions/履歴の詳細',
  component: EndedSessionDetailContent,
  parameters: {
    layout: 'fullscreen',
    ...detailParameters(endedSessionViews.completed),
  },
  args: { view: endedSessionViews.completed },
  decorators: [
    (Story) => (
      <SessionBrowseStoryFrame
        basePath="/sessions/history"
        user={viewer}
        list={
          <HistoryBrowse
            viewerId={viewer.userId}
            fetcher={fetchEndedSessionHistory}
          />
        }
      >
        <Story />
      </SessionBrowseStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof EndedSessionDetailContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '完了' };

export const Reviewed: Story = {
  name: 'レビューを投稿済み',
  args: { view: endedSessionViews.reviewed },
};

export const ReviewedMobile: Story = {
  ...Reviewed,
  name: 'レビューを投稿済み（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const RecapManager: Story = {
  name: '振り返りを編集できる主催者',
  args: {
    view: {
      ...endedSessionViews.completed,
      recap: { ...endedSessionViews.completed.recap, canEdit: true },
    },
  },
};

export const ReviewUnavailable: Story = {
  name: 'レビューを読み込めない',
  args: { view: endedSessionViews.reviewUnavailable },
};

export const Cancelled: Story = {
  name: '中止',
  args: { view: endedSessionViews.cancelled },
  parameters: detailParameters(endedSessionViews.cancelled),
};

export const Host: Story = {
  name: '主催者（作成しただけ）',
  args: { view: endedSessionViews.host },
  parameters: detailParameters(endedSessionViews.host),
};

export const Spectator: Story = {
  name: '観戦',
  args: { view: endedSessionViews.spectator },
  parameters: detailParameters(endedSessionViews.spectator),
};

export const NoSchedule: Story = {
  name: '確定日程なし',
  args: { view: endedSessionViews.noSchedule },
  parameters: detailParameters(endedSessionViews.noSchedule),
};

export const NoScenario: Story = {
  name: 'シナリオなし',
  args: { view: endedSessionViews.noScenario },
  parameters: detailParameters(endedSessionViews.noScenario),
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Loading: Story = {
  name: '読み込み中',
  render: () => <EndedSessionDetailSkeleton />,
};

export const LoadingMobile: Story = {
  ...Loading,
  name: '読み込み中（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
