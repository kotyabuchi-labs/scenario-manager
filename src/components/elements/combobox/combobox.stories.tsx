import { useState } from 'react';

import { Combobox } from './combobox';

import { Grid, VStack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof Combobox> = {
  title: 'Elements/Combobox',
  component: Combobox,
  tags: ['autodocs'],
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    focusStyle: { control: 'select', options: ['ring', 'field'] },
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
    noResultsText: {
      control: 'text',
      description: '検索結果なし時のテキスト',
    },
  },
};

export default meta;

type Story = StoryObj<typeof Combobox>;

const tags = [
  { label: 'ホラー', value: 'horror' },
  { label: 'ファンタジー', value: 'fantasy' },
  { label: 'SF', value: 'sf' },
  { label: '現代', value: 'modern' },
  { label: '歴史', value: 'history' },
  { label: 'ミステリー', value: 'mystery' },
  { label: 'コメディ', value: 'comedy' },
  { label: 'アクション', value: 'action' },
];

/**
 * デフォルト
 */
export const Default: Story = {
  name: '既定',
  args: {
    items: tags,
    placeholder: 'タグを検索',
  },
};

/**
 * 選択済み
 */
export const WithValue: Story = {
  name: '値あり',
  render: () => {
    const [value, setValue] = useState(['horror']);
    return (
      <Combobox
        items={tags}
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="タグを検索"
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
      <Combobox
        items={tags}
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="タグを検索（複数可）"
        multiple
      />
    );
  },
};

/**
 * システム選択
 */
export const SystemSelect: Story = {
  name: 'システムの選択',
  args: {
    items: [
      { label: 'クトゥルフ神話TRPG 第7版', value: 'coc7' },
      { label: 'クトゥルフ神話TRPG 第6版', value: 'coc6' },
      { label: 'ダンジョンズ＆ドラゴンズ 5版', value: 'dnd5e' },
      { label: 'ソード・ワールド2.5', value: 'sw25' },
      { label: 'ソード・ワールド2.0', value: 'sw20' },
      { label: 'アリアンロッド2E', value: 'ar2e' },
      { label: 'インセイン', value: 'insane' },
      { label: 'シノビガミ', value: 'shinobigami' },
    ],
    placeholder: 'システムを検索',
  },
};

/**
 * 無効状態
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    items: tags,
    placeholder: '検索できません',
    disabled: true,
  },
};

/**
 * カスタム検索結果なしメッセージ
 */
export const CustomNoResults: Story = {
  name: '該当なしの文言の指定',
  args: {
    items: tags,
    placeholder: 'タグを検索',
    noResultsText: '一致するタグが見つかりません',
  },
};

export const SizesAndVariants: Story = {
  name: 'サイズとバリエーション',
  render: () => (
    <Grid columns={{ base: 1, md: 2 }} gap="3">
      {(['form', 'minimal'] as const).map((variant) => (
        <VStack key={variant} alignItems="stretch" gap="3">
          {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
            <Combobox
              key={size}
              items={tags}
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
