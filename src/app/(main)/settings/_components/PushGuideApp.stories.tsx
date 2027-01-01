import { PushGuideApp } from './PushGuideApp';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/PushGuideApp',
  component: PushGuideApp,
} satisfies Meta<typeof PushGuideApp>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
