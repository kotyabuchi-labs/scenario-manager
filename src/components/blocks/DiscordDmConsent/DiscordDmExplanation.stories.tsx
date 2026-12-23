import { DiscordDmExplanation } from './DiscordDmExplanation';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/DiscordDmExplanation',
  component: DiscordDmExplanation,
  tags: ['autodocs'],
  args: { headingRef: null },
} satisfies Meta<typeof DiscordDmExplanation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
