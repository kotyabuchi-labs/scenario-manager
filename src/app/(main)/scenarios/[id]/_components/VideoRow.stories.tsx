import { fn } from 'storybook/test';

import { videoFixture } from './ScenarioDetailPanel/fixtures';
import { VideoRow } from './VideoRow';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/VideoRow',
  component: VideoRow,
  parameters: { layout: 'padded' },
  args: {
    video: videoFixture,
    position: 1,
    isRevealed: false,
    onReveal: fn(),
    isOwn: false,
    isBusy: false,
    onDelete: fn(),
  },
  render: (args) => (
    <ul>
      <VideoRow {...args} />
    </ul>
  ),
} satisfies Meta<typeof VideoRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定（ネタバレを隠している）' };

export const Revealed: Story = {
  name: 'ネタバレを開いた',
  args: { isRevealed: true },
};

export const Own: Story = {
  name: '自分が登録した動画',
  args: { isOwn: true, isRevealed: true },
};

export const Busy: Story = {
  name: '保存中の自分の動画',
  args: { isOwn: true, isRevealed: true, isBusy: true },
};
