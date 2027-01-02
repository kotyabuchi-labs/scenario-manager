import { mockChannelGuilds } from '../../__mocks__/channelTemplateMocks';
import { BotPermissionNotice } from './BotPermissionNotice';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/BotPermissionNotice',
  component: BotPermissionNotice,
  args: {
    tone: 'neutral',
    title: 'Botの権限が足りません',
    guildId: '900000000000000001',
    botPermissions: {
      missing: ['ロールの管理', '接続'],
      botInvite: mockChannelGuilds.botInvite,
    },
    isChecking: false,
  },
} satisfies Meta<typeof BotPermissionNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Checking: Story = {
  name: '確かめ直している途中',
  args: { isChecking: true },
};

export const Rejected: Story = {
  name: '作成に失敗したとき',
  args: {
    tone: 'danger',
    title: 'Botの権限が足りず、チャンネルを作成できませんでした',
  },
};

export const AllMissing: Story = {
  name: 'すべての権限が足りない（スマホ）',
  args: {
    botPermissions: {
      missing: [
        'チャンネルを見る',
        'メッセージを送信',
        'スレッドでメッセージを送信',
        '公開スレッドの作成',
        '非公開スレッドの作成',
        'メッセージ履歴を読む',
        '接続',
        '発言',
        '動画',
        'チャンネルの管理',
        'ロールの管理',
      ],
      botInvite: mockChannelGuilds.botInvite,
    },
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
