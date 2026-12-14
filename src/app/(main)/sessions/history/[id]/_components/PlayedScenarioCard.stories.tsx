import { playedScenario } from '../__mocks__/endedSessionView';
import { PlayedScenarioCard } from './PlayedScenarioCard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/PlayedScenarioCard',
  component: PlayedScenarioCard,
  args: { scenario: playedScenario },
} satisfies Meta<typeof PlayedScenarioCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoImage: Story = {
  name: '画像なし',
  args: { scenario: { ...playedScenario, scenarioImageUrl: null } },
};

export const NoReviews: Story = {
  name: 'レビュー0件',
  args: { scenario: { ...playedScenario, reviewCount: 0, avgRating: null } },
};

export const NoScenario: Story = {
  name: 'シナリオなし',
  args: { scenario: null },
};
