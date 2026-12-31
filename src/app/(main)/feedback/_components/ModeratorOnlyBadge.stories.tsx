import { ModeratorOnlyBadge } from './ModeratorOnlyBadge';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/共通/Components/ModeratorOnlyBadge',
  component: ModeratorOnlyBadge,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ModeratorOnlyBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
