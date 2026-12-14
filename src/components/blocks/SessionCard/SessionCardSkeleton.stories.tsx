import { SessionCardSkeleton } from './SessionCardSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SessionCardSkeleton',
  component: SessionCardSkeleton,
  tags: ['autodocs'],
} satisfies Meta<typeof SessionCardSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定', args: { hasAction: true } };

export const Stacked: Story = {
  name: '縦に並べる',
  args: { layout: 'stacked', hasDescription: true },
};

export const Mobile: Story = {
  name: 'スマホ',
  ...Default,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
