import { mockChannelGuilds } from '../../__mocks__/channelTemplateMocks';
import { CreationNotice } from './CreationNotice';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/CreationNotice',
  component: CreationNotice,
  args: {
    failure: { message: 'チャンネルを作成できませんでした' },
  },
} satisfies Meta<typeof CreationNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const MissingPermissions: Story = {
  name: 'Botの権限が足りない',
  args: {
    failure: {
      message: 'Botの権限が足りず、チャンネルを作成できませんでした',
      rejection: {
        guildId: '900000000000000001',
        botPermissions: {
          missing: ['ロールの管理', '接続'],
          botInvite: mockChannelGuilds.botInvite,
        },
        rejectedAt: 0,
      },
    },
  },
};

export const MissingPermissionsMobile: Story = {
  ...MissingPermissions,
  name: 'Botの権限が足りない（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
