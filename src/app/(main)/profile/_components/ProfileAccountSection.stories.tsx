import { profileSettingsArgs } from '../__mocks__/profile';
import { ProfileAccountSection } from './ProfileAccountSection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Profile/設定/Components/ProfileAccountSection',
  component: ProfileAccountSection,
  args: {
    ...profileSettingsArgs.account,
    isSaving: false,
  },
} satisfies Meta<typeof ProfileAccountSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** Discord のアカウント名が取れないときは「Discord」だけを出す。 */
export const WithoutDiscordName: Story = {
  name: 'Discord名なし',
  args: { discordName: null },
};

/** プロフィールの更新中はログアウトを押せない。 */
export const Saving: Story = { name: '保存中', args: { isSaving: true } };
