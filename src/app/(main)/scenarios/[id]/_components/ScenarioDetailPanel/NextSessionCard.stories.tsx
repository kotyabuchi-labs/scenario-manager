import { isNil } from 'ramda';

import { sessionFixtures } from './fixtures';
import { NextSessionCard } from './NextSessionCard';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const [session] = sessionFixtures;
if (isNil(session) || isNil(session.schedule)) {
  throw new Error('開催日程が設定されたセッション例が必要です');
}

const meta = {
  title: 'Pages/Scenarios/詳細/Components/NextSessionCard',
  component: NextSessionCard,
  args: { session },
  decorators: [
    (Story) => (
      <div className={styles.asideStory_column}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NextSessionCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoStartTime: Story = {
  name: '時刻未定',
  args: {
    session: { ...session, schedule: { ...session.schedule, startTime: null } },
  },
};

export const Unlimited: Story = {
  name: '上限なし',
  args: { session: { ...session, maxParticipantCount: null } },
};

export const Full: Story = {
  name: '満席',
  args: {
    session: { ...session, maxParticipantCount: session.participantCount },
  },
};
