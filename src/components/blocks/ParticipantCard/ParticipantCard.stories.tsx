import { ParticipantCard, type ParticipantCardProps } from './ParticipantCard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ParticipantCard',
  component: ParticipantCard,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof ParticipantCard>;

export default meta;
type Story = StoryObj<ParticipantCardProps>;

export const WithImage: Story = {
  name: '画像あり',
  args: {
    name: 'はるか',
    image: '/storybook/avatar-haruka.jpg',
    participantType: 'KEEPER',
    isHost: true,
  },
};

export const WithInitialAndDetail: Story = {
  name: '頭文字と補足つき',
  args: {
    name: '雨宮',
    participantType: 'PLAYER',
    detail: 'キャラシあり',
  },
};

export const Vacant: Story = { name: '空席', args: { variant: 'vacant' } };
