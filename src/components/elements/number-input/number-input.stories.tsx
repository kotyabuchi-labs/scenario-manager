import { useState } from 'react';

import { NumberInput } from './number-input';

import { Grid, VStack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof NumberInput> = {
  title: 'Elements/NumberInput',
  component: NumberInput,
  tags: ['autodocs'],
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    focusStyle: { control: 'select', options: ['ring', 'field'] },
    layout: { control: 'select', options: ['stacked', 'stepper'] },
    min: {
      control: 'number',
      description: '最小値',
    },
    max: {
      control: 'number',
      description: '最大値',
    },
    step: {
      control: 'number',
      description: 'ステップ値',
    },
    label: {
      control: 'text',
      description: 'ラベル',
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
};

export default meta;

type Story = StoryObj<typeof NumberInput>;

/**
 * デフォルト
 */
export const Default: Story = {
  name: '既定',
  args: {
    placeholder: '数値を入力',
  },
};

/**
 * ラベル付き
 */
export const WithLabel: Story = {
  name: 'ラベルつき',
  args: {
    label: 'プレイ人数',
    placeholder: '人数',
    min: 1,
    max: 20,
  },
};

/**
 * 範囲制限あり
 */
export const WithRange: Story = {
  name: '範囲つき',
  args: {
    min: 1,
    max: 10,
    placeholder: '1〜10',
  },
};

/**
 * 制御された状態
 */
export const Controlled: Story = {
  name: '外部で制御',
  render: () => {
    const [value, setValue] = useState('5');
    return (
      <div>
        <NumberInput
          value={value}
          onValueChange={(details) => setValue(details.value)}
          label="数量"
          min={1}
          max={99}
        />
        <p style={{ marginTop: '8px', color: '#666' }}>現在の値: {value}</p>
      </div>
    );
  },
};

/**
 * ステップ指定
 */
export const WithStep: Story = {
  name: '刻みつき',
  args: {
    label: '価格（100円単位）',
    min: 0,
    max: 10000,
    step: 100,
    placeholder: '価格',
  },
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
 * プレイ時間入力
 */
export const PlaytimeInput: Story = {
  name: 'プレイ時間の入力',
  args: {
    label: 'プレイ時間（時間）',
    min: 1,
    max: 24,
    step: 1,
    placeholder: '時間',
  },
};

/**
 * 参加費入力
 */
export const FeeInput: Story = {
  name: '参加費の入力',
  render: () => {
    const [value, setValue] = useState('0');
    return (
      <div>
        <NumberInput
          value={value}
          onValueChange={(details) => setValue(details.value)}
          label="参加費（円）"
          min={0}
          max={100000}
          step={100}
          placeholder="0"
        />
        <p style={{ marginTop: '8px', color: '#666' }}>
          {Number(value) === 0 ? '無料' : `${Number(value).toLocaleString()}円`}
        </p>
      </div>
    );
  },
};

export const SizesAndVariants: Story = {
  name: 'サイズとバリエーション',
  render: () => (
    <Grid columns={{ base: 1, md: 2 }} gap="3">
      {(['stacked', 'stepper'] as const).map((layout) => (
        <VStack key={layout} alignItems="stretch" gap="3">
          {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
            <NumberInput
              key={size}
              defaultValue="2"
              min={1}
              max={5}
              size={size}
              layout={layout}
              focusStyle={size === 'lg' ? 'field' : 'ring'}
              label={layout + ' / ' + size}
            />
          ))}
        </VStack>
      ))}
    </Grid>
  ),
};
