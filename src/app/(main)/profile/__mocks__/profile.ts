import type { ComponentProps } from 'react';
import type { ProfileSettings } from '../_components/ProfileSettings';

export const profileSettingsArgs = {
  userId: '01HKEEPER00000000000000001',
  avatar: '/storybook/avatar-haruka.jpg',
  initialValues: {
    nickname: 'あかね',
    userName: 'akane_trpg',
    bio: '週末にTRPGを遊んでいます。\n探索や会話を楽しむ卓が好きです。',
  },
  discordDmEnabled: false,
  channelTemplateCount: 2,
  account: {
    discordName: 'akane_trpg',
    roleLabel: 'メンバー',
    registeredDate: '2026年4月12日',
  },
} satisfies ComponentProps<typeof ProfileSettings>;
