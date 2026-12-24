import { fn } from 'storybook/test';

import { DiscordDmAnswerButtons } from './DiscordDmAnswerButtons';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/DiscordDmAnswerButtons',
  component: DiscordDmAnswerButtons,
  tags: ['autodocs'],
  args: {
    submittingAnswer: null,
    loadingText: '保存中...',
    onAnswer: fn(),
  },
} satisfies Meta<typeof DiscordDmAnswerButtons>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Accepting: Story = {
  name: '受け取るを送信中',
  args: { submittingAnswer: true },
};

export const Declining: Story = {
  name: '受け取らないを送信中',
  args: { submittingAnswer: false },
};
