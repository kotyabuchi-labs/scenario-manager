import { DuplicateScenarioLink } from './DuplicateScenarioLink';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/共通/Components/DuplicateScenarioLink',
  component: DuplicateScenarioLink,
  parameters: { nextjs: { appDirectory: true } },
  args: { scenarioId: 'registered' },
} satisfies Meta<typeof DuplicateScenarioLink>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
