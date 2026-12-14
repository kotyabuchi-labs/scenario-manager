import { SearchQueryLengthAlert } from './SearchQueryLengthAlert';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SearchQueryLengthAlert',
  component: SearchQueryLengthAlert,
  args: { failureId: 1 },
} satisfies Meta<typeof SearchQueryLengthAlert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const QueryTooLong: Story = { name: '検索条件が多すぎる' };
