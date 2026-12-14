import { SessionPhaseBadge } from './SessionPhaseBadge';

import { SessionPhases } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Blocks/SessionPhaseBadge',
  component: SessionPhaseBadge,
  args: { phase: 'RECRUITING' },
} satisfies Meta<typeof SessionPhaseBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const AllPhases: Story = {
  name: 'すべての段階',
  render: () => (
    <>
      {Object.values(SessionPhases).map(({ value }) => (
        <SessionPhaseBadge key={value} phase={value} />
      ))}
    </>
  ),
};
