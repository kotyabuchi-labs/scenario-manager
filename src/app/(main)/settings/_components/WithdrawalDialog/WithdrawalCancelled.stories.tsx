import { withdrawalSessions } from '../../__mocks__/withdrawalSessions';
import { WithdrawalCancelled } from './WithdrawalCancelled';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/WithdrawalCancelled',
  component: WithdrawalCancelled,
  args: {
    sessions: withdrawalSessions.filter(({ willCancel }) => willCancel),
    headingId: 'cancelled',
    isPending: false,
  },
} satisfies Meta<typeof WithdrawalCancelled>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Alone: Story = {
  name: '本人しかいない',
  args: {
    sessions: withdrawalSessions
      .filter(({ willCancel }) => willCancel)
      .map((session) => ({ ...session, confirmedCount: 0, pendingCount: 0 })),
  },
};
