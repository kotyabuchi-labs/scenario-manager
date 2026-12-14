import { SessionDetailBackLink } from './SessionDetailBackLink';

import type { Meta, StoryObj } from '@storybook/react';

const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionDetailBackLink',
  component: SessionDetailBackLink,
  tags: ['autodocs'],
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/sessions/${id}`, query: { view: 'calendar' } },
    },
  },
} satisfies Meta<typeof SessionDetailBackLink>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Upcoming: Story = { name: '予定' };

export const Recruitment: Story = {
  name: '募集',
  parameters: {
    nextjs: {
      navigation: { pathname: `/recruitments/${id}`, query: { q: '探索' } },
    },
  },
};

export const History: Story = {
  name: '履歴',
  parameters: {
    nextjs: {
      navigation: {
        pathname: `/sessions/history/${id}`,
        query: { roles: 'keeper' },
      },
    },
  },
};
