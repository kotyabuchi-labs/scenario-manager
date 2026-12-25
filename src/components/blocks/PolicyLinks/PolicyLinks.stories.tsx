import { fn } from 'storybook/test';

import { PolicyLinks } from './PolicyLinks';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/PolicyLinks',
  component: PolicyLinks,
  args: { onNavigate: fn() },
} satisfies Meta<typeof PolicyLinks>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
