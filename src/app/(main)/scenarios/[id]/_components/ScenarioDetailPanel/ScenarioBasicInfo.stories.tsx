import { scenarioFixture } from './fixtures';
import { ScenarioBasicInfo } from './ScenarioBasicInfo';

import type { Meta, StoryObj } from '@storybook/react';

const scenario = {
  ...scenarioFixture,
  system: { ...scenarioFixture.system, name: 'クトゥルフ神話TRPG（7版）' },
  author: '潮見ルカ',
  createdAt: '2026-09-30T15:00:00Z',
  distributeUrl: 'https://umibe.booth.pm/items/123',
};

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioBasicInfo',
  component: ScenarioBasicInfo,
  args: { scenario },
} satisfies Meta<typeof ScenarioBasicInfo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定（BOOTH）' };

export const Talto: Story = {
  name: 'TALTO',
  args: {
    scenario: { ...scenario, distributeUrl: 'https://talto.cc/projects/umibe' },
  },
};

export const ExternalSite: Story = {
  name: '外部サイト',
  args: {
    scenario: { ...scenario, distributeUrl: scenarioFixture.distributeUrl },
  },
};

export const NoDistribution: Story = {
  name: '配布 URL なし',
  args: { scenario: { ...scenario, distributeUrl: null } },
};

export const NoAuthor: Story = {
  name: '作者なし',
  args: { scenario: { ...scenario, author: null } },
};

export const LongAuthor: Story = {
  name: '長い作者名',
  args: {
    scenario: {
      ...scenario,
      author: '潮見ルカと海辺の町の物語を紡ぐシナリオ制作サークル',
    },
  },
};
