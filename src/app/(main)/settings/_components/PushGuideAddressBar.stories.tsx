import { PushGuideAddressBar } from './PushGuideAddressBar';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/PushGuideAddressBar',
  component: PushGuideAddressBar,
} satisfies Meta<typeof PushGuideAddressBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
