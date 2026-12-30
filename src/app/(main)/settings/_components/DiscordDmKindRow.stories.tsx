import { useState } from 'react';
import { expect, fn } from 'storybook/test';

import { DiscordDmKindRow } from './DiscordDmKindRow';
import { DISCORD_DM_SAVE_FAILED_MESSAGE } from './schema';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/DiscordDmKindRow',
  component: DiscordDmKindRow,
  args: {
    kind: 'SESSION_DAY_BEFORE',
    enabled: true,
    onEnabledChange: fn(),
  },
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof DiscordDmKindRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  render: (args) => {
    const [enabled, setEnabled] = useState(args.enabled);
    return (
      <DiscordDmKindRow
        {...args}
        enabled={enabled}
        onEnabledChange={setEnabled}
      />
    );
  },
};

export const Off: Story = {
  name: 'オフ',
  args: { kind: 'DATE_NOT_CONFIRMED', enabled: false },
};

/** 保存を待っているあいだ。押しても切り替わらない。 */
export const Saving: Story = {
  name: '保存中',
  args: { isSaving: true },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('switch'));
    await expect(args.onEnabledChange).not.toHaveBeenCalled();
    await expect(canvas.getByRole('switch')).toBeChecked();
  },
};

export const Failed: Story = {
  name: '保存失敗',
  args: { failureMessage: DISCORD_DM_SAVE_FAILED_MESSAGE },
};
