import { useState } from 'react';
import { Eye, EyeSlash, PencilSimple } from '@phosphor-icons/react/ssr';

import { RadioGroup } from './radio-group';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof RadioGroup> = {
  title: 'Elements/RadioGroup',
  component: RadioGroup,
  tags: ['autodocs'],
  argTypes: {
    orientation: {
      control: 'select',
      options: ['horizontal', 'vertical'],
      description: '配置方向',
    },
    disabled: {
      control: 'boolean',
      description: '無効状態',
    },
  },
};

export default meta;

type Story = StoryObj<typeof RadioGroup>;

const visibilityItems = [
  { label: '公開', value: 'public' },
  { label: '限定公開', value: 'limited' },
  { label: '非公開', value: 'private' },
];

/**
 * デフォルト（横並び）
 */
export const Default: Story = {
  name: '既定',
  args: {
    items: visibilityItems,
    defaultValue: 'public',
    name: 'visibility',
  },
};

/**
 * 縦並び
 */
export const Vertical: Story = {
  name: '縦並び',
  args: {
    items: visibilityItems,
    defaultValue: 'public',
    orientation: 'vertical',
    name: 'visibility-vertical',
  },
};

/**
 * 制御された状態
 */
export const Controlled: Story = {
  name: '外部で制御',
  render: () => {
    const [value, setValue] = useState('public');
    return (
      <div>
        <RadioGroup
          items={visibilityItems}
          value={value}
          onValueChange={(details) => setValue(details.value ?? 'public')}
          name="visibility-controlled"
        />
        <p style={{ marginTop: '16px', color: '#666' }}>選択中: {value}</p>
      </div>
    );
  },
};

/**
 * 1つの帯の中の切り替え
 */
export const Segment: Story = {
  name: '帯の切り替え',
  args: {
    'aria-label': '役割で絞り込む',
    items: [
      { label: 'すべて', value: 'all' },
      { label: 'GM', value: 'GM' },
      { label: 'PL', value: 'PL' },
    ],
    defaultValue: 'all',
    variant: 'segment',
    name: 'role',
  },
};

/** 幅いっぱいの帯を同じ幅に分け、名前の前に絵を置く。 */
export const SegmentEqual: Story = {
  name: '帯の切り替え・同じ幅',
  args: {
    'aria-label': '観戦者の権限',
    items: [
      {
        label: '編集',
        value: 'write',
        leadingVisual: <PencilSimple size={14} />,
      },
      { label: '閲覧', value: 'read', leadingVisual: <Eye size={14} /> },
      {
        label: '非表示',
        value: 'hidden',
        leadingVisual: <EyeSlash size={14} />,
      },
    ],
    defaultValue: 'read',
    variant: 'segment',
    itemWidth: 'equal',
    name: 'access',
  },
};

/** 指で押しやすい高さにする。 */
export const SegmentEqualMedium: Story = {
  name: '帯の切り替え・同じ幅・高い',
  args: { ...SegmentEqual.args, size: 'md', name: 'access-md' },
};

/**
 * 一部無効な選択肢
 */
export const WithDisabledItems: Story = {
  name: '無効な項目あり',
  args: {
    items: [
      { label: '通常', value: 'normal' },
      { label: 'プレミアム（準備中）', value: 'premium', disabled: true },
      { label: 'エンタープライズ', value: 'enterprise' },
    ],
    defaultValue: 'normal',
    name: 'plan',
  },
};

/**
 * 全体が無効
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    items: visibilityItems,
    defaultValue: 'public',
    disabled: true,
    name: 'visibility-disabled',
  },
};

/**
 * 二択
 */
export const Binary: Story = {
  name: '2択',
  args: {
    items: [
      { label: 'はい', value: 'yes' },
      { label: 'いいえ', value: 'no' },
    ],
    defaultValue: 'yes',
    name: 'confirmation',
  },
};

/**
 * 難易度選択
 */
export const DifficultySelection: Story = {
  name: '難易度の選択',
  args: {
    items: [
      { label: '初心者向け', value: 'beginner' },
      { label: '中級者向け', value: 'intermediate' },
      { label: '上級者向け', value: 'advanced' },
    ],
    defaultValue: 'intermediate',
    name: 'difficulty',
  },
};

/** 1つずつ離れたボタン形の選択肢。横並びは同じ幅に分ける。 */
export const Option: Story = {
  name: 'ボタン形',
  args: {
    items: [
      { label: 'テキスト', value: 'text' },
      { label: 'ボイス', value: 'voice' },
    ],
    defaultValue: 'text',
    variant: 'option',
    name: 'option',
  },
};

/** 文字の幅に合わせて並べる。 */
export const OptionHug: Story = {
  name: 'ボタン形・文字の幅',
  args: { ...Option.args, itemWidth: 'hug', name: 'option-hug' },
};

/** 名前と説明を左にそろえて縦に並べる。 */
export const OptionVertical: Story = {
  name: 'ボタン形・説明つき',
  args: {
    items: [
      {
        label: '全員が閲覧・投稿できる',
        value: 'everyone',
        description: 'GM・PL全員・観戦者',
      },
      {
        label: '特定のPLだけ閲覧・投稿できる',
        value: 'write',
        description: '対象のPLとGMだけのやりとり',
      },
    ],
    defaultValue: 'write',
    variant: 'option',
    orientation: 'vertical',
    name: 'option-vertical',
  },
};

/** 名前の前に頭文字を置く。選べない項目は、理由の説明だけを薄くしない。 */
export const OptionVerticalInitial: Story = {
  name: 'ボタン形・頭文字つき',
  args: {
    items: [
      {
        label: '週末TRPG部',
        value: 'weekend',
        initial: '週',
      },
      {
        label: 'シナリオ交換所',
        value: 'exchange',
        initial: 'シ',
        disabled: true,
        description: '権限なし',
      },
    ],
    defaultValue: 'weekend',
    variant: 'option',
    orientation: 'vertical',
    name: 'option-vertical-initial',
  },
};
