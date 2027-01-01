import type { ComponentProps } from 'react';
import type { ProfileSettings } from '../_components/ProfileSettings';

export const profileSettingsArgs = {
  avatar: '/storybook/avatar-haruka.jpg',
  isDiscordLinked: true,
  initialValues: {
    nickname: 'あかね',
    userName: 'akane_trpg',
    bio: '週末にTRPGを遊んでいます。\n探索や会話を楽しむ卓が好きです。',
  },
} satisfies ComponentProps<typeof ProfileSettings>;
