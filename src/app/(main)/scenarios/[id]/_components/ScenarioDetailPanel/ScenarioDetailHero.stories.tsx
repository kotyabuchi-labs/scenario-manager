import { fn } from 'storybook/test';

import { scenarioFixture } from './fixtures';
import { ScenarioDetailActions } from './ScenarioDetailActions';
import { ScenarioDetailHero } from './ScenarioDetailHero';

import { ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const scenario = {
  ...scenarioFixture,
  name: '深海より還る声',
  author: '潮見ルカ',
  createdAt: '2026-09-30T15:00:00Z',
};

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioDetailHero',
  component: ScenarioDetailHero,
  args: {
    scenario,
    actions: (
      <ScenarioDetailActions
        scenarioId={scenario.scenarioId}
        distributeUrl={scenario.distributeUrl}
        canEdit={false}
        isLoggedIn
        isFavorite
        isPlayed={false}
        onSetFavorite={fn(async () => ok(undefined))}
        onTogglePlayed={fn(async () => ok(undefined))}
      />
    ),
  },
  argTypes: { actions: { control: false } },
} satisfies Meta<typeof ScenarioDetailHero>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoImage: Story = {
  name: '画像なし',
  args: { scenario: { ...scenario, scenarioImageUrl: null } },
};

export const NoAuthor: Story = {
  name: '作者なし',
  args: { scenario: { ...scenario, author: null } },
};

export const LongTitle: Story = {
  name: '長いタイトル',
  args: {
    scenario: {
      ...scenario,
      name: '深海より還る声、あるいは誰も帰らない港に残された最後の航海日誌',
    },
  },
};
