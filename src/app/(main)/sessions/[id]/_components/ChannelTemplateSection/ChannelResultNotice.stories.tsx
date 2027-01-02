import { ChannelResultNotice } from './ChannelResultNotice';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ChannelResultNotice',
  component: ChannelResultNotice,
  args: {
    template: {
      status: 'created',
      templateName: 'いつもの卓',
      channelCount: 3,
      isDeleting: false,
      isDeletionFailed: true,
      openChannel: null,
      unlinkedParticipants: [],
    },
    isDeleting: false,
    isDeleted: false,
    isCreated: false,
  },
} satisfies Meta<typeof ChannelResultNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DeletionFailed: Story = { name: '既定' };

export const DeletionFailedMobile: Story = {
  ...DeletionFailed,
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Deleted: Story = {
  name: '削除し終えた',
  args: { template: undefined, isDeleted: true },
};
