import { SessionBrowseSkeleton } from './SessionBrowseSkeleton';
import { SessionShell } from './SessionShell';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionBrowseSkeleton',
  component: SessionBrowseSkeleton,
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof SessionBrowseSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Upcoming: Story = {
  name: '予定',
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions' } },
  },
  render: () => (
    <SessionShell basePath="/sessions" list={<SessionBrowseSkeleton />} />
  ),
};

export const DetailOpen: Story = {
  ...Upcoming,
  name: '詳細を開いた状態',
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/01ARZ3NDEKTSV4RRFFQ69G5FAV' },
    },
  },
};
