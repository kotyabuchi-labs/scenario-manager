import type { ComponentProps } from 'react';
import type { AppSettings } from '../_components/AppSettings';

export const appSettingsArgs = {
  discordDmEnabled: false,
  channelTemplateCount: 2,
  account: {
    discordName: 'akane_trpg',
    roleLabel: 'メンバー',
    registeredDate: '2026年4月12日',
  },
} satisfies ComponentProps<typeof AppSettings>;
