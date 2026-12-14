import { SessionShell } from '../../../_components/SessionShell';
import { HistoryBrowseSkeleton } from './HistoryBrowseSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/履歴/Components/HistoryBrowseSkeleton',
  component: HistoryBrowseSkeleton,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/history' },
    },
  },
  decorators: [
    (Story) => <SessionShell basePath="/sessions/history" list={<Story />} />,
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof HistoryBrowseSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
