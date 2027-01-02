import type { ComponentProps } from 'react';
import type { AppSettings } from '../_components/AppSettings';
import type { NotificationKind } from '../_components/notificationKinds';
import type { DiscordDmKind } from '../_components/schema';

export const appSettingsArgs = {
  isPushRegistered: false,
  pushOptOuts: [] as NotificationKind[],
  discordDmEnabled: false,
  discordDmOptOuts: [] as DiscordDmKind[],
  channelTemplateCount: 2,
  loginMethods: {
    discord: { accountName: 'akane_trpg' },
    google: { accountName: 'akane@example.com' },
  },
  account: {
    roleLabel: 'メンバー',
    registeredDate: '2026年4月12日',
  },
} satisfies ComponentProps<typeof AppSettings>;
