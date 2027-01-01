import { ModeratorDeletionWarning } from './ModeratorDeletionWarning';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/ModeratorDeletionWarning',
  component: ModeratorDeletionWarning,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ModeratorDeletionWarning>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
