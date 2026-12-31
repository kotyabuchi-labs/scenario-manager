import { fn } from 'storybook/test';

import { CheckVideoListButton } from './CheckVideoListButton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/CheckVideoListButton',
  component: CheckVideoListButton,
  parameters: { layout: 'padded' },
  args: { onClick: fn() },
} satisfies Meta<typeof CheckVideoListButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
