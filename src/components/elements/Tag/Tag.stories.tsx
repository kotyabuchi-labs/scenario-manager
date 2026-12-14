import { Tag } from './Tag';

import { Flex, Stack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';

const sizes = ['xs', 'sm', 'md'] as const;

const meta = {
  title: 'Elements/Tag',
  component: Tag,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    label: { control: 'text' },
    color: { control: 'text' },
    size: {
      control: 'inline-radio',
      options: [...sizes],
    },
  },
} satisfies Meta<typeof Tag>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 色付き（DB の OKLCH 基準色から bg/text を導出）
 */
export const Default: Story = {
  name: '既定',
  args: {
    label: 'ホラー',
    color: 'oklch(0.65 0.18 20)',
  },
};

/**
 * 色未設定（グレーにフォールバック）
 */
export const NoColor: Story = {
  name: '色なし',
  args: {
    label: '未分類',
    color: null,
  },
};

const palette = [
  { label: 'ホラー', color: 'oklch(0.65 0.18 20)' },
  { label: 'ファンタジー', color: 'oklch(0.65 0.15 150)' },
  { label: 'SF', color: 'oklch(0.65 0.15 260)' },
  { label: '現代', color: 'oklch(0.65 0.13 300)' },
  { label: '和風', color: 'oklch(0.65 0.14 60)' },
  { label: 'コメディ', color: 'oklch(0.7 0.16 100)' },
  { label: 'シリアス', color: 'oklch(0.6 0.1 250)' },
  { label: '未分類', color: null },
];

/** 各サイズで動的色とフォールバックを確認する。 */
export const SizesAndPalette: Story = {
  name: 'サイズと色',
  args: { label: 'タグ' },
  render: () => (
    <Stack gap="2">
      {sizes.map((size) => (
        <Flex key={size} gap="2" alignItems="center" flexWrap="wrap">
          <span>{size}</span>
          {palette.map(({ label, color }) => (
            <Tag key={label} label={label} color={color} size={size} />
          ))}
        </Flex>
      ))}
    </Stack>
  ),
};
