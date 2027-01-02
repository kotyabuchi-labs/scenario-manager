import { mockUnlinkedParticipants } from '../../__mocks__/channelTemplateMocks';
import { UnlinkedParticipants } from './UnlinkedParticipants';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/UnlinkedParticipants',
  component: UnlinkedParticipants,
  args: { participants: mockUnlinkedParticipants },
} satisfies Meta<typeof UnlinkedParticipants>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const One: Story = {
  name: '1人',
  args: { participants: mockUnlinkedParticipants.slice(0, 1) },
};
