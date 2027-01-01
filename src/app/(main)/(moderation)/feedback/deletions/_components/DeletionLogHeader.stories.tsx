import { DeletionLogHeader } from './DeletionLogHeader';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/削除の記録/Components/DeletionLogHeader',
  component: DeletionLogHeader,
  parameters: { layout: 'padded' },
  args: { count: 3 },
} satisfies Meta<typeof DeletionLogHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
/** 読み込み中と取得できなかったとき */
export const WithoutCount: Story = {
  name: '件数なし',
  render: () => <DeletionLogHeader />,
};
