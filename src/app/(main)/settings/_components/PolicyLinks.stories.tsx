import { PolicyLinks } from './PolicyLinks';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/PolicyLinks',
  component: PolicyLinks,
} satisfies Meta<typeof PolicyLinks>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
