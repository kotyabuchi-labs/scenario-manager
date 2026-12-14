import { TodoCardSkeleton } from './TodoCardSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/TodoCardSkeleton',
  component: TodoCardSkeleton,
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof TodoCardSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
