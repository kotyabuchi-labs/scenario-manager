import { FeedbackScreenshot } from './FeedbackScreenshot';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/FeedbackScreenshot',
  component: FeedbackScreenshot,
  args: { url: '/storybook/scenario-umibe.jpg' },
} satisfies Meta<typeof FeedbackScreenshot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '通常' };

export const LoadError: Story = {
  name: '読み込み失敗',
  args: { url: 'data:image/png;base64,' },
};
