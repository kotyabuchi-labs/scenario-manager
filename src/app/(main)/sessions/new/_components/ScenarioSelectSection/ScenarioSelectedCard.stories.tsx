import { fn } from 'storybook/test';

import { scenarioFixture } from './fixtures';
import { ScenarioSelectedCard } from './ScenarioSelectedCard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/作成/Components/ScenarioSelectedCard',
  component: ScenarioSelectedCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
  args: {
    onClear: fn(),
    onChange: fn(),
  },
} satisfies Meta<typeof ScenarioSelectedCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * プレイ人数・プレイ時間が範囲指定のシナリオ
 */
export const Default: Story = {
  name: '既定',
  args: {
    scenario: scenarioFixture,
  },
};

/**
 * プレイ人数が固定のシナリオ
 */
export const FixedPlayers: Story = {
  name: '人数固定',
  args: {
    scenario: {
      scenarioId: '01HTESTSCENARIO002BBBB',
      name: '星辰の彼方へ',
      author: null,
      systemName: 'ソード・ワールド2.5',
      systemColor: 'oklch(0.674 0.103 153)',
      minPlayer: 4,
      maxPlayer: 4,
      minPlaytime: 60,
      maxPlaytime: 60,
      handoutType: 'PUBLIC',
      scenarioImageUrl: null,
    },
  },
};

/**
 * プレイ人数・プレイ時間が未設定のシナリオ
 */
export const Unset: Story = {
  name: '未設定',
  args: {
    scenario: {
      scenarioId: '01HTESTSCENARIO003CCCC',
      name: '長いシナリオ名のテスト：これは非常に長いシナリオ名で、行を折り返して表示される場合の動作を確認するためのものです',
      author: null,
      systemName: 'インセイン',
      systemColor: 'oklch(0.674 0.103 20)',
      minPlayer: null,
      maxPlayer: null,
      minPlaytime: null,
      maxPlaytime: null,
      handoutType: 'NONE',
      scenarioImageUrl: null,
    },
  },
};
