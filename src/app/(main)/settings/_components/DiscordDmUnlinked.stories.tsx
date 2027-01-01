import { DiscordDmUnlinked } from './DiscordDmUnlinked';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/DiscordDmUnlinked',
  component: DiscordDmUnlinked,
} satisfies Meta<typeof DiscordDmUnlinked>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
