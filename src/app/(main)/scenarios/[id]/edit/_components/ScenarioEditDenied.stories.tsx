import { ScenarioEditDenied } from './ScenarioEditDenied';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/編集/Components/ScenarioEditDenied',
  component: ScenarioEditDenied,
  parameters: { nextjs: { appDirectory: true } },
  args: { scenarioId: 'scenario-seaside' },
} satisfies Meta<typeof ScenarioEditDenied>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
