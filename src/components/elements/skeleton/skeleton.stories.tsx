import { Skeleton, SkeletonAvatar, SkeletonCard, SkeletonText } from './';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Skeleton',
  component: Skeleton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof Skeleton>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト（テキスト）
 */
export const Default: Story = {
  name: '既定',
  args: {
    width: 200,
    height: 16,
  },
};

/**
 * 複数行テキスト
 */
export const TextLines: Story = {
  name: '文章の行',
  args: {
    variant: 'text',
    width: 200,
    lines: 3,
  },
};

/**
 * 円形
 */
export const Circle: Story = {
  name: '円',
  args: {
    variant: 'circle',
    width: 48,
    height: 48,
  },
};

/**
 * 長方形
 */
export const Rectangle: Story = {
  name: '長方形',
  args: {
    variant: 'rectangle',
    width: 200,
    height: 120,
  },
};

/**
 * アニメーションなし
 */
export const NoAnimation: Story = {
  name: '動きなし',
  args: {
    width: 200,
    height: 16,
    animate: false,
  },
};

/**
 * プリセット: テキスト
 */
export const PresetText: Story = {
  name: '文章の型',
  args: {
    width: 200,
    lines: 3,
  },
  render: () => <SkeletonText lines={3} />,
};

/**
 * プリセット: アバター
 */
export const PresetAvatar: Story = {
  name: 'アバターの型',
  args: {
    width: 200,
  },
  render: () => <SkeletonAvatar />,
};

/**
 * プリセット: カード
 */
export const PresetCard: Story = {
  name: 'カードの型',
  args: {
    width: 240,
  },
  render: () => <SkeletonCard />,
};
