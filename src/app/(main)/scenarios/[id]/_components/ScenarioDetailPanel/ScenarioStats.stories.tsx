import { ScenarioStats } from './ScenarioStats';

import type { Meta, StoryObj } from '@storybook/react';

const scenario = {
  minPlayer: 2,
  maxPlayer: 3,
  minPlaytime: 240,
  maxPlaytime: 300,
  avgRating: 4.6,
};

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioStats',
  component: ScenarioStats,
  args: { scenario, playedCount: 42 },
} satisfies Meta<typeof ScenarioStats>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoRating: Story = {
  name: '評価なし',
  args: { scenario: { ...scenario, avgRating: null } },
};

export const NoPlayerCountOrPlaytime: Story = {
  name: '人数・時間未設定',
  args: {
    scenario: {
      ...scenario,
      minPlayer: null,
      maxPlayer: null,
      minPlaytime: null,
      maxPlaytime: null,
    },
  },
};

export const NoPlayers: Story = {
  name: 'プレイ済み 0人',
  args: { playedCount: 0 },
};
