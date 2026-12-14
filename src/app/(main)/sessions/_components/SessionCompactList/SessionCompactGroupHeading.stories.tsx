import { SessionCompactGroupHeading } from './SessionCompactGroupHeading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/SessionCompactGroupHeading',
  component: SessionCompactGroupHeading,
  args: { title: '参加予定' },
} satisfies Meta<typeof SessionCompactGroupHeading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithCount: Story = { name: '件数つき', args: { count: 3 } };
