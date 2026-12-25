import { expect, mocked } from 'storybook/test';

import { updateDiscordDmPreference } from '../actions';
import { ProfileNotificationSection } from './ProfileNotificationSection';
import { DISCORD_DM_SAVE_FAILED_MESSAGE } from './schema';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Profile/設定/Components/ProfileNotificationSection',
  component: ProfileNotificationSection,
  args: { discordDmEnabled: false },
} satisfies Meta<typeof ProfileNotificationSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const toggle: NonNullable<Story['play']> = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('switch', { name: 'Discord DM通知' }));
};

export const Default: Story = { name: '既定' };

export const On: Story = { name: 'オン', args: { discordDmEnabled: true } };

/** 切り替えの保存を待っているあいだ。もう一度押しても送信しない。 */
export const Saving: Story = {
  name: '保存中',
  beforeEach: () => {
    const response =
      Promise.withResolvers<
        Awaited<ReturnType<typeof updateDiscordDmPreference>>
      >();
    mocked(updateDiscordDmPreference).mockReturnValue(response.promise);
    return () => response.resolve(ok(undefined));
  },
  play: async (context) => {
    await toggle(context);
    await expect(
      await context.canvas.findByText('設定を保存しています'),
    ).toBeVisible();
  },
};

/** 利用者を確認できずに保存できなかったときは、失敗に理由を続けて出す。 */
export const FailedByViewer: Story = {
  name: '利用者を確認できず保存失敗',
  beforeEach: () => {
    mocked(updateDiscordDmPreference).mockResolvedValue(
      err({
        reason: 'unavailable',
        message: '利用者を確認できませんでした。時間をおいて再度お試しください',
      }),
    );
  },
  play: async (context) => {
    await toggle(context);
    await expect(
      await context.canvas.findByText(
        /保存できませんでした。利用者を確認できませんでした/,
      ),
    ).toBeVisible();
  },
};

/** 保存に失敗すると、最後に保存した設定へ戻る。 */
export const Failed: Story = {
  name: '保存失敗',
  beforeEach: () => {
    mocked(updateDiscordDmPreference).mockResolvedValue(
      err({ message: DISCORD_DM_SAVE_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    await toggle(context);
    await expect(
      await context.canvas.findByText(/保存できませんでした/),
    ).toBeVisible();
  },
};
