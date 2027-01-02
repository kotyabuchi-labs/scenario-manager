import { withdrawalSessions } from '../../__mocks__/withdrawalSessions';
import { WithdrawalSessionSummary } from './WithdrawalSessionSummary';

import type { Meta, StoryObj } from '@storybook/react';

const [session] = withdrawalSessions;
if (!session) throw new Error('見本のセッションがありません');

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/WithdrawalSessionSummary',
  component: WithdrawalSessionSummary,
  args: { session, withCounts: true },
} satisfies Meta<typeof WithdrawalSessionSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '人数つき' };

export const LongName: Story = {
  name: '長い名前',
  args: { session: { ...session, sessionName: '長い名前の卓'.repeat(12) } },
};
