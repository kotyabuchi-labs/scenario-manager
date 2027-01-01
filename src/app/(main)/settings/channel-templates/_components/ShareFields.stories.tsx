import { ShareFields } from './ShareFields';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ShareFields',
  component: ShareFields,
  args: { shareId: 'K7M2QX9R4TBN' },
} satisfies Meta<typeof ShareFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
