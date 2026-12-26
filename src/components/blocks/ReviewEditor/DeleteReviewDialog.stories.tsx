import { fn } from 'storybook/test';

import { DeleteReviewDialog } from './DeleteReviewDialog';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/DeleteReviewDialog',
  component: DeleteReviewDialog,
  parameters: { layout: 'fullscreen' },
  args: { open: true, onClose: fn(), onDelete: fn(), onExitComplete: fn() },
} satisfies Meta<typeof DeleteReviewDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
