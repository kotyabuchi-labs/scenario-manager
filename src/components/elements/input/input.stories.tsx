import {
  CurrencyJpy,
  Link as LinkIcon,
  MagnifyingGlass,
} from '@phosphor-icons/react/ssr';

import { Input } from './input';

import { Grid, VStack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Input',
  component: Input,
  tags: ['autodocs'],
  argTypes: {
    focusStyle: { control: 'select', options: ['ring', 'field'] },
    size: {
      control: 'select',
      options: ['xs', 'sm', 'md', 'lg'],
      description: 'サイズバリアント',
    },
    type: {
      control: 'select',
      options: ['text', 'email', 'url', 'number', 'password', 'tel'],
      description: '入力タイプ',
    },
    placeholder: {
      control: 'text',
      description: 'プレースホルダー',
    },
    disabled: {
      control: 'boolean',
      description: '無効状態',
    },
  },
} satisfies Meta<typeof Input>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト
 */
export const Default: Story = {
  name: '既定',
  args: {
    placeholder: 'テキストを入力',
  },
};

/**
 * サイズバリエーション
 */
export const Sizes: Story = {
  name: 'サイズ',
  render: () => (
    <VStack alignItems="stretch" gap="3">
      <Input size="xs" placeholder="Extra Small" />
      <Input size="sm" placeholder="Small" />
      <Input size="md" placeholder="Medium（デフォルト）" />
      <Input size="lg" placeholder="Large" />
    </VStack>
  ),
};

/**
 * 入力タイプバリエーション
 */
export const Types: Story = {
  name: '種類',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Input type="text" placeholder="テキスト" />
      <Input type="email" placeholder="email@example.com" />
      <Input type="url" placeholder="https://example.com" />
      <Input type="number" placeholder="数値" />
      <Input type="password" placeholder="パスワード" />
      <Input type="tel" placeholder="電話番号" />
    </div>
  ),
};

/**
 * 無効状態
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    placeholder: '入力できません',
    disabled: true,
  },
};

/**
 * 値入力済み
 */
export const WithValue: Story = {
  name: '値あり',
  args: {
    defaultValue: '入力済みの値',
  },
};

/**
 * 数値入力（min/max指定）
 */
export const NumberWithRange: Story = {
  name: '範囲つきの数値',
  args: {
    type: 'number',
    min: 1,
    max: 20,
    placeholder: '1〜20の数値',
  },
};

/**
 * prefix付き（検索アイコン）
 */
export const WithPrefix: Story = {
  name: '前置きつき',
  args: {
    prefix: <MagnifyingGlass size={16} />,
    placeholder: 'シナリオを検索...',
  },
};

/**
 * suffix付き（単位表示）
 */
export const WithSuffix: Story = {
  name: '後置きつき',
  args: {
    suffix: <span>円</span>,
    type: 'number',
    placeholder: '金額を入力',
  },
};

/**
 * prefix + suffix 両方
 */
export const WithPrefixAndSuffix: Story = {
  name: '前置き・後置きつき',
  args: {
    prefix: <CurrencyJpy size={16} />,
    suffix: <span>.00</span>,
    type: 'number',
    placeholder: '金額',
  },
};

/**
 * prefix/suffix + サイズバリエーション
 */
export const PrefixSuffixSizes: Story = {
  name: '前置き・後置きのサイズ',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Input
        size="sm"
        prefix={<MagnifyingGlass size={14} />}
        placeholder="Small"
      />
      <Input
        size="md"
        prefix={<MagnifyingGlass size={16} />}
        placeholder="Medium（デフォルト）"
      />
      <Input
        size="lg"
        prefix={<MagnifyingGlass size={18} />}
        placeholder="Large"
      />
    </div>
  ),
};

/**
 * prefix付きURL入力
 */
export const UrlWithPrefix: Story = {
  name: '前置きつきの URL',
  args: {
    prefix: <LinkIcon size={16} />,
    type: 'url',
    placeholder: 'https://example.com',
  },
};

/**
 * prefix付き無効状態
 */
export const PrefixDisabled: Story = {
  name: '前置き・無効',
  args: {
    prefix: <MagnifyingGlass size={16} />,
    placeholder: '検索できません',
    disabled: true,
  },
};

export const FocusStyles: Story = {
  name: 'フォーカスの見た目',
  render: () => (
    <Grid columns={{ base: 1, md: 2 }} gap="3">
      {(['ring', 'field'] as const).map((focusStyle) => (
        <VStack key={focusStyle} alignItems="stretch" gap="3">
          <Input focusStyle={focusStyle} placeholder={focusStyle} />
          <Input
            focusStyle={focusStyle}
            prefix={<MagnifyingGlass aria-hidden="true" />}
            placeholder={`アイコン付き / ${focusStyle}`}
          />
        </VStack>
      ))}
    </Grid>
  ),
};
