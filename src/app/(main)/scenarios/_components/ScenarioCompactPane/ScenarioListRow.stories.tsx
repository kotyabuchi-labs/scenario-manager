import { createScenario } from '../ScenarioListPanel/fixtures';
import { ScenarioListRow } from './ScenarioListRow';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioListRow',
  component: ScenarioListRow,
  args: {
    scenario: createScenario(),
    isSelected: false,
    listHref: '/scenarios',
  },
} satisfies Meta<typeof ScenarioListRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Selected: Story = { name: '選択中', args: { isSelected: true } };
