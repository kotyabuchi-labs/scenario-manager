import { PushGuideNext } from './PushGuideNext';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/PushGuideNext',
  component: PushGuideNext,
} satisfies Meta<typeof PushGuideNext>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
