import { ParticipantsOnlyBadge } from './ParticipantsOnlyBadge';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/ParticipantsOnlyBadge',
  component: ParticipantsOnlyBadge,
} satisfies Meta<typeof ParticipantsOnlyBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
