import { FeedbackBrowseSkeleton } from './FeedbackBrowseSkeleton';
import { FeedbackShell } from './FeedbackShell';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/一覧/Components/FeedbackBrowseSkeleton',
  component: FeedbackBrowseSkeleton,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/feedback' } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  render: () => <FeedbackShell list={<FeedbackBrowseSkeleton />} />,
} satisfies Meta<typeof FeedbackBrowseSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const Compact: Story = {
  name: '縮めた一覧',
  parameters: {
    nextjs: {
      navigation: { pathname: '/feedback/01ARZ3NDEKTSV4RRFFQ69G5FAV' },
    },
  },
};
