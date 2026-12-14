import { SessionShell } from '../../sessions/_components/SessionShell';
import { RecruitmentBrowseSkeleton } from './RecruitmentBrowseSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/一覧/Components/RecruitmentBrowseSkeleton',
  component: RecruitmentBrowseSkeleton,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/recruitments' } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  render: () => (
    <SessionShell
      basePath="/recruitments"
      list={<RecruitmentBrowseSkeleton />}
    />
  ),
} satisfies Meta<typeof RecruitmentBrowseSkeleton>;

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
      navigation: { pathname: '/recruitments/01ARZ3NDEKTSV4RRFFQ69G5FAV' },
    },
  },
};
