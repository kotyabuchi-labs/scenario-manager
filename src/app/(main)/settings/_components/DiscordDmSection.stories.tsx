import { expect, mocked } from 'storybook/test';

import { updateDiscordDmKind, updateDiscordDmPreference } from '../actions';
import { DiscordDmSection } from './DiscordDmSection';
import { NOTIFICATION_SAVE_FAILED_MESSAGE } from './schema';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { DiscordDmKind } from './schema';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/DiscordDmSection',
  component: DiscordDmSection,
  args: {
    discordDmEnabled: false,
    discordDmOptOuts: [] as DiscordDmKind[],
    inputId: 'discord-dm',
  },
} satisfies Meta<typeof DiscordDmSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const toggle: NonNullable<Story['play']> = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('switch', { name: 'DM通知' }));
};

export const Default: Story = { name: '既定' };

export const On: Story = { name: 'オン', args: { discordDmEnabled: true } };

export const SomeKindsOff: Story = {
  name: '一部の種類がオフ',
  args: {
    discordDmEnabled: true,
    discordDmOptOuts: ['SESSION_HOUR_BEFORE'],
  },
};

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
      context.canvas.getByRole('switch', { name: 'DM通知' }),
    ).toBeChecked();
  },
};

/** 利用者を確認できずに保存できなかったときは、失敗に理由を続けて出す。 */
export const FailedByViewer: Story = {
  name: '利用者を確認できず保存失敗',
  beforeEach: () => {
    mocked(updateDiscordDmPreference).mockResolvedValue(
      err({
        reason: 'unavailable',
        message: '利用者を確認できませんでした',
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
      err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    await toggle(context);
    await expect(
      await context.canvas.findByText(/保存できませんでした/),
    ).toBeVisible();
  },
};

/** 種類の保存に失敗すると、その行だけが元へ戻り、行に失敗を出す。 */
export const KindFailed: Story = {
  name: '種類の保存失敗',
  args: { discordDmEnabled: true },
  beforeEach: () => {
    mocked(updateDiscordDmKind).mockResolvedValue(
      err({ message: NOTIFICATION_SAVE_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    const dayBefore = canvas.getByRole('switch', {
      name: 'セッションの開始 前日',
    });
    await userEvent.click(dayBefore);
    await expect(await canvas.findByText(/保存できませんでした/)).toBeVisible();
    await expect(dayBefore).toBeChecked();
  },
};
