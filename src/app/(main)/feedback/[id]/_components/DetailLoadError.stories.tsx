import { DetailLoadError } from './DetailLoadError';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/DetailLoadError',
  component: DetailLoadError,
  parameters: { layout: 'padded', nextjs: { appDirectory: true } },
  args: { subject: 'コメント' },
  tags: ['autodocs'],
} satisfies Meta<typeof DetailLoadError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
