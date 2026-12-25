import { DotsThreeVertical } from '@phosphor-icons/react/ssr';

import { ParticipantCard, type ParticipantCardProps } from './ParticipantCard';

import { IconButton } from '@/components/elements/icon-button/icon-button';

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

export const WithAction: Story = {
  name: '操作つき（長い名前）',
  args: {
    name: '夜更かしが好きなキーパー見習いの雨宮',
    participantType: 'PLAYER',
    detail: 'キャラシあり',
    action: (
      <IconButton
        type="button"
        size="xs"
        variant="ghost"
        status="secondary"
        aria-label="夜更かしが好きなキーパー見習いの雨宮の操作"
      >
        <DotsThreeVertical size={18} weight="bold" />
      </IconButton>
    ),
  },
};

export const Withdrawn: Story = {
  name: '辞退した人',
  args: { variant: 'withdrawn', name: '雨宮', detail: '提出 2件' },
};

export const Vacant: Story = { name: '空席', args: { variant: 'vacant' } };
