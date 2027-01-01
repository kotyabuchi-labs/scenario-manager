import { AccessLabelPills } from './AccessLabelPills';
import { KEEPER_ONLY } from './channelLabels';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/AccessLabelPills',
  component: AccessLabelPills,
  args: {
    labels: [
      { who: 'PL全員', access: 'write' },
      { who: '観戦者', access: 'read' },
    ],
  },
} satisfies Meta<typeof AccessLabelPills>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Missing: Story = {
  name: '人数に届かない番号',
  args: {
    labels: [
      { who: 'PC1', access: 'write' },
      { who: 'PC5 該当なし', access: null },
    ],
  },
};
export const KeeperOnly: Story = {
  name: 'GMのみ',
  args: { labels: [{ who: KEEPER_ONLY, access: null }] },
};
