import { endedSessionViews } from '../__mocks__/endedSessionView';
import { CompanionsSection } from './CompanionsSection';

import type { Meta, StoryObj } from '@storybook/react';

const { participants, currentUserId } = endedSessionViews.completed;

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/CompanionsSection',
  component: CompanionsSection,
  args: { participants, currentUserId },
} satisfies Meta<typeof CompanionsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const OnePerson: Story = {
  name: '1人',
  args: { participants: participants.slice(0, 1) },
};

export const NoImages: Story = {
  name: '画像なし',
  args: {
    participants: participants.map((participant) => ({
      ...participant,
      image: null,
    })),
  },
};
