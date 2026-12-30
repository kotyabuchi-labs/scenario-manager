import { appSettingsArgs } from '../__mocks__/settings';
import { AccountSection } from './AccountSection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/AccountSection',
  component: AccountSection,
  args: appSettingsArgs.account,
} satisfies Meta<typeof AccountSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** Discord のアカウント名が取れないときは「Discord」だけを出す。 */
export const WithoutDiscordName: Story = {
  name: 'Discord名なし',
  args: { discordName: null },
};
