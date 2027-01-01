import { appSettingsArgs } from '../__mocks__/settings';
import { AccountSection } from './AccountSection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/AccountSection',
  component: AccountSection,
  args: {
    startingProvider: null,
    ...appSettingsArgs.account,
    loginMethods: appSettingsArgs.loginMethods,
    linkResult: null,
    onLink: () => {},
  },
} satisfies Meta<typeof AccountSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** アカウント名が届いていないときは「連携済み」と出す。 */
export const WithoutAccountName: Story = {
  name: 'アカウント名なし',
  args: {
    loginMethods: {
      discord: { accountName: null },
      google: { accountName: null },
    },
  },
};

export const DiscordUnlinked: Story = {
  name: 'Discord未連携',
  args: {
    loginMethods: { ...appSettingsArgs.loginMethods, discord: null },
  },
};

export const LongAccountName: Story = {
  name: '長いアカウント名（スマホ）',
  args: {
    loginMethods: {
      discord: null,
      google: {
        accountName: 'akane.long.account.name.for.trpg.sessions@example.com',
      },
    },
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const LinkConflict: Story = {
  name: '別の登録で使われている',
  args: {
    loginMethods: { ...appSettingsArgs.loginMethods, google: null },
    linkResult: { provider: 'google', section: 'account', status: 'conflict' },
  },
};
