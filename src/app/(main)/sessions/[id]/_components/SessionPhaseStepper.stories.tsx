import { SessionPhaseStepper } from './SessionPhaseStepper';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { SessionPhases } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';

const phases = [
  SessionPhases.RECRUITING.value,
  SessionPhases.PREPARATION.value,
  SessionPhases.IN_PROGRESS.value,
  SessionPhases.COMPLETED.value,
  SessionPhases.CANCELLED.value,
] as const;

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionPhaseStepper',
  component: SessionPhaseStepper,
  tags: ['autodocs'],
  args: { phase: SessionPhases.RECRUITING.value },
  decorators: [
    (Story) => (
      <BrowsePanel layout="detail">
        <Story />
      </BrowsePanel>
    ),
  ],
} satisfies Meta<typeof SessionPhaseStepper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recruiting: Story = { name: '募集中' };
export const Preparation: Story = {
  name: '準備中',
  args: { phase: SessionPhases.PREPARATION.value },
};
export const InProgress: Story = {
  name: '開催中',
  args: { phase: SessionPhases.IN_PROGRESS.value },
};
export const Completed: Story = {
  name: '完了',
  args: { phase: SessionPhases.COMPLETED.value },
};
export const Cancelled: Story = {
  name: '中止',
  args: { phase: SessionPhases.CANCELLED.value },
};
export const AllPhases: Story = {
  name: 'すべての段階',
  render: () => (
    <>
      {phases.map((phase) => (
        <SessionPhaseStepper key={phase} phase={phase} />
      ))}
    </>
  ),
};
export const Mobile: Story = {
  name: 'スマホ',
  ...Preparation,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
