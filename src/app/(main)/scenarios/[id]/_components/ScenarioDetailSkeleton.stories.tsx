import { ScenarioDetailSkeleton } from './ScenarioDetailSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ScenarioDetailSkeleton',
  component: ScenarioDetailSkeleton,
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'panelWide', isRotated: false } },
} satisfies Meta<typeof ScenarioDetailSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
