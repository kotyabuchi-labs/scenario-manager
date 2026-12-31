import { useState } from 'react';

import { Select } from './select';

import { Grid, VStack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof Select> = {
  title: 'Elements/Select',
  component: Select,
  tags: ['autodocs'],
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    focusStyle: { control: 'select', options: ['ring', 'field'] },
    variant: { control: 'select', options: ['form', 'minimal', 'subtle'] },
    placeholder: {
      control: 'text',
      description: 'プレースホルダー',
    },
    disabled: {
      control: 'boolean',
      description: '無効状態',
    },
    multiple: {
      control: 'boolean',
      description: '複数選択',
    },
  },
};

export default meta;

type Story = StoryObj<typeof Select>;

const systems = [
  { label: 'クトゥルフ神話TRPG 第7版', value: 'coc7' },
  { label: 'ダンジョンズ＆ドラゴンズ 5版', value: 'dnd5e' },
  { label: 'ソード・ワールド2.5', value: 'sw25' },
  { label: 'アリアンロッド2E', value: 'ar2e' },
  { label: 'インセイン', value: 'insane' },
];

/**
 * デフォルト
 */
export const Default: Story = {
  name: '既定',
  args: {
    items: systems,
    placeholder: 'システムを選択',
  },
};

/**
 * 選択済み
 */
export const WithValue: Story = {
  name: '値あり',
  render: () => {
    const [value, setValue] = useState(['coc7']);
    return (
      <Select
        items={systems}
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="システムを選択"
      />
    );
  },
};

/**
 * 複数選択
 */
export const Multiple: Story = {
  name: '複数選択',
  render: () => {
    const [value, setValue] = useState<string[]>([]);
    return (
      <Select
        items={systems}
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="システムを選択（複数可）"
        multiple
      />
    );
  },
};

/** 見出しごとにまとめ、2行目に説明を出す */
export const Grouped: Story = {
  name: '見出しと説明',
  args: {
    'aria-label': '果物',
    items: [
      { label: 'りんご', value: 'apple', group: '国産', description: '青森' },
      { label: 'みかん', value: 'orange', group: '国産', description: '愛媛' },
      {
        label: 'バナナ',
        value: 'banana',
        group: '輸入',
        description: 'フィリピン・エクアドル・グアテマラ',
      },
    ],
    defaultValue: ['orange'],
    defaultOpen: true,
  },
};

/**
 * 無効な選択肢を含む
 */
export const WithDisabledItems: Story = {
  name: '無効な項目あり',
  args: {
    items: [
      { label: '利用可能', value: 'available' },
      { label: '準備中', value: 'preparing', disabled: true },
      { label: '利用可能2', value: 'available2' },
    ],
    placeholder: 'オプションを選択',
  },
};

/**
 * 無効状態
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    items: systems,
    placeholder: '選択できません',
    disabled: true,
  },
};

/**
 * 複数選択（選択済み・グルーピング確認用）
 *
 * 連続して選択されたアイテムがグルーピング表示されることを確認するストーリー。
 * 初期値で連続する3アイテムを選択状態にしている。
 */
export const MultipleWithSelection: Story = {
  name: '複数選択・選択あり',
  render: () => {
    const [value, setValue] = useState(['coc7', 'dnd5e', 'sw25']);
    return (
      <Select
        items={systems}
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="システムを選択（複数可）"
        multiple
      />
    );
  },
};

/**
 * 長いリスト
 */
export const LongList: Story = {
  name: '長い一覧',
  args: {
    items: Array.from({ length: 20 }).map((_, i) => ({
      label: `オプション ${i + 1}`,
      value: `option-${i + 1}`,
    })),
    placeholder: 'オプションを選択',
  },
};

export const SizesAndVariants: Story = {
  name: 'サイズとバリエーション',
  render: () => (
    <Grid columns={{ base: 1, md: 2 }} gap="3">
      {(['form', 'minimal', 'subtle'] as const).map((variant) => (
        <VStack key={variant} alignItems="stretch" gap="3">
          {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
            <Select
              key={size}
              items={systems}
              size={size}
              variant={variant}
              focusStyle={size === 'lg' ? 'field' : 'ring'}
              placeholder={variant + ' / ' + size}
            />
          ))}
        </VStack>
      ))}
    </Grid>
  ),
};

export const WithValueNote: Story = {
  name: '選んだ値の補足つき',
  args: { items: systems, defaultValue: ['coc7'], valueNote: '10月19日（月）' },
};
