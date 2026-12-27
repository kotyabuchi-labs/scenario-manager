import { ScenarioMasterError } from './ScenarioMasterError';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/一覧/Components/ScenarioMasterError',
  component: ScenarioMasterError,
  parameters: { nextjs: { appDirectory: true } },
} satisfies Meta<typeof ScenarioMasterError>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
