import { ModalDismissButton } from './ModalDismissButton';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof ModalDismissButton> = {
  title: 'Elements/ModalDismissButton',
  component: ModalDismissButton,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof ModalDismissButton>;

export const Default: Story = {
  name: '既定',
  args: { children: 'キャンセル' },
};

export const Disabled: Story = {
  name: '無効',
  args: { children: '継続する', disabled: true },
};
