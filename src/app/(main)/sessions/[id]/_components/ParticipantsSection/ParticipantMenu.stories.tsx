import { ParticipantMenu } from './ParticipantMenu';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ParticipantMenu',
  component: ParticipantMenu,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  args: { name: '潮見', onRemove: () => {} },
} satisfies Meta<typeof ParticipantMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Opened: Story = {
  name: '開いた状態',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '潮見の操作' }));
  },
};
