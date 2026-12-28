import { useState } from 'react';

import { SearchField } from './SearchField';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SearchField',
  component: SearchField,
  args: {
    label: 'フィードバックを検索',
    placeholder: '同じ要望がないか探す',
    value: '',
    onChange: () => {},
    onSubmit: () => {},
  },
  render: function Render({ value: initialValue, ...args }) {
    const [value, setValue] = useState(initialValue);
    return <SearchField {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof SearchField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Filled: Story = {
  name: '入力あり',
  args: { value: 'ダークモード' },
};
export const FilledMobile: Story = {
  ...Filled,
  name: '入力あり（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
