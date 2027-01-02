import { withdrawalSessions } from '../../__mocks__/withdrawalSessions';
import { WithdrawalLeaving } from './WithdrawalLeaving';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/WithdrawalLeaving',
  component: WithdrawalLeaving,
  args: {
    sessions: withdrawalSessions.filter(({ willCancel }) => !willCancel),
  },
} satisfies Meta<typeof WithdrawalLeaving>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
