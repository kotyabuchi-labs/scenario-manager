import { fn } from 'storybook/test';

import { ImportTemplate } from './ImportTemplate';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ImportTemplate',
  component: ImportTemplate,
  args: { shareLink: null, isLimitReached: false, onImported: fn() },
} satisfies Meta<typeof ImportTemplate>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
