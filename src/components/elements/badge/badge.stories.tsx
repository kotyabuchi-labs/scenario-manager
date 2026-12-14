import { Check } from '@phosphor-icons/react/ssr';

import { Badge } from './badge';

import { Flex, Stack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';

const variants = [
  'success',
  'recruiting',
  'warning',
  'error',
  'neutral',
  'muted',
  'subtle',
] as const;
const sizes = ['xs', 'sm', 'md'] as const;

const meta = {
  title: 'Elements/Badge',
  component: Badge,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    variant: {
      control: 'select',
      options: [...variants],
    },
    size: { control: 'inline-radio', options: [...sizes] },
    showDot: {
      control: 'boolean',
    },
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * デフォルト状態（neutral）
 */
export const Default: Story = {
  name: '既定',
  args: {
    children: 'Draft',
  },
};

/**
 * Success（公開中、完了）
 */
export const Success: Story = {
  name: '成功',
  args: {
    variant: 'success',
    children: 'Active',
  },
};

/**
 * Recruiting（募集中）
 */
export const Recruiting: Story = {
  name: '募集中',
  args: {
    variant: 'recruiting',
    children: '募集中',
  },
};

/**
 * Warning（保留中、準備中）
 */
export const Warning: Story = {
  name: '警告',
  args: {
    variant: 'warning',
    children: 'Pending',
  },
};

/**
 * Error（エラー、中止）
 */
export const ErrorVariant: Story = {
  name: 'エラー',
  args: {
    variant: 'error',
    children: 'Error',
  },
};

/**
 * Neutral（下書き、非公開）
 */
export const Neutral: Story = {
  name: '中立',
  args: {
    variant: 'neutral',
    children: 'Draft',
  },
};

/**
 * ドット付き
 */
export const WithDot: Story = {
  name: '点つき',
  args: {
    variant: 'success',
    children: 'Active',
    showDot: true,
  },
};

/**
 * アイコン付き（承認済みなど）
 */
export const WithIcon: Story = {
  name: 'アイコンつき',
  args: {
    variant: 'success',
    children: '承認済み',
    icon: <Check size={14} weight="bold" aria-hidden="true" />,
  },
};

/** 各サイズと全色の組み合わせを確認する。 */
export const SizesAndVariants: Story = {
  name: 'サイズとバリエーション',
  args: { children: 'ラベル' },
  render: () => (
    <Stack gap="2">
      {sizes.map((size) => (
        <Flex key={size} gap="2" alignItems="center" flexWrap="wrap">
          <span>{size}</span>
          {variants.map((variant) => (
            <Badge key={variant} size={size} variant={variant}>
              {variant}
            </Badge>
          ))}
        </Flex>
      ))}
    </Stack>
  ),
};

/**
 * セッション状態の実用例
 *
 * 募集中=recruiting / 参加予定=success / 締切間近=warning / 完了=success
 */
export const SessionStatuses: Story = {
  name: 'セッションの状態',
  args: {
    children: 'セッション状態',
  },
  render: () => (
    <Flex gap="2" flexWrap="wrap">
      <Badge variant="recruiting">募集中</Badge>
      <Badge variant="success">参加予定</Badge>
      <Badge variant="warning">締切間近</Badge>
      <Badge variant="success">完了</Badge>
    </Flex>
  ),
};
