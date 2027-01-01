import type { ComponentProps } from 'react';
import type { AppSettings } from '../_components/AppSettings';
import type { DiscordDmKind } from '../_components/schema';

export const appSettingsArgs = {
  isPushRegistered: false,
  discordDmEnabled: false,
  discordDmOptOuts: [] as DiscordDmKind[],
  channelTemplateCount: 2,
  account: {
    discordName: 'akane_trpg',
    roleLabel: 'メンバー',
    registeredDate: '2026年4月12日',
  },
} satisfies ComponentProps<typeof AppSettings>;
