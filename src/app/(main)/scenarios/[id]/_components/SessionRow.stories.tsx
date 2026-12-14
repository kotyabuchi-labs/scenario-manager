import { isNil } from 'ramda';

import { sessionFixtures } from './ScenarioDetailPanel/fixtures';
import { SessionRow } from './SessionRow';

import type { Meta, StoryObj } from '@storybook/react';

const [upcomingSession, unscheduledSession, pastSession] = sessionFixtures;
if (isNil(upcomingSession) || isNil(unscheduledSession) || isNil(pastSession)) {
  throw new Error('今後・日程未定・過去のセッション例が必要です');
}

const meta = {
  title: 'Pages/Scenarios/詳細/Components/SessionRow',
  component: SessionRow,
  parameters: { layout: 'padded' },
  args: { session: upcomingSession, isUpcoming: true },
} satisfies Meta<typeof SessionRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '今後の日程' };

export const Past: Story = {
  name: '過去の日程',
  args: { session: pastSession, isUpcoming: false },
};

export const Unscheduled: Story = {
  name: '日程未定',
  args: { session: unscheduledSession, isUpcoming: false },
};
