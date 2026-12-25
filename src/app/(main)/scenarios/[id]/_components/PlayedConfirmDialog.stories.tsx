import { fn } from 'storybook/test';

import { PlayedConfirmDialog } from './PlayedConfirmDialog';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/PlayedConfirmDialog',
  component: PlayedConfirmDialog,
  parameters: { layout: 'fullscreen' },
  args: { open: true, onClose: fn(), onPost: fn() },
} satisfies Meta<typeof PlayedConfirmDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
