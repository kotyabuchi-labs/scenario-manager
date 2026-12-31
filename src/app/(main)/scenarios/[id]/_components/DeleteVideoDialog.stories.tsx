import { fn } from 'storybook/test';

import { DeleteVideoDialog } from './DeleteVideoDialog';
import { videoFixture } from './ScenarioDetailPanel/fixtures';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/DeleteVideoDialog',
  component: DeleteVideoDialog,
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    video: videoFixture,
    onClose: fn(),
    onDelete: fn(),
    onExitComplete: fn(),
  },
} satisfies Meta<typeof DeleteVideoDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Niconico: Story = {
  name: 'ニコニコ動画',
  args: {
    video: { ...videoFixture, videoUrl: 'https://www.nicovideo.jp/watch/sm9' },
  },
};
