import { PolicyNote } from './PolicyNote';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/PolicyNote',
  component: PolicyNote,
  tags: ['autodocs'],
} satisfies Meta<typeof PolicyNote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
