import { WithdrawalEffects } from './WithdrawalEffects';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/WithdrawalEffects',
  component: WithdrawalEffects,
  args: { isHighlighted: true, warningId: 'warning' },
} satisfies Meta<typeof WithdrawalEffects>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Plain: Story = {
  name: '中止の警告の下',
  args: { isHighlighted: false },
};
