import { useState } from 'react';

import { DatePicker, parseDate } from './date-picker';

import { Grid, VStack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof DatePicker> = {
  title: 'Elements/DatePicker',
  component: DatePicker,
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
    selectionMode: {
      control: 'select',
      options: ['single', 'multiple', 'range'],
      description: '選択モード',
    },
    locale: {
      control: 'text',
      description: 'ロケール',
    },
  },
};

export default meta;

type Story = StoryObj<typeof DatePicker>;

/**
 * デフォルト
 */
export const Default: Story = {
  name: '既定',
  args: {
    placeholder: '日付を選択',
  },
};

/**
 * 初期値あり
 */
export const WithValue: Story = {
  name: '値あり',
  render: () => {
    const [value, setValue] = useState([parseDate('2024-06-15')]);
    return (
      <DatePicker
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="日付を選択"
      />
    );
  },
};

/**
 * 範囲選択
 */
export const RangeSelection: Story = {
  name: '範囲選択',
  render: () => {
    const [value, setValue] = useState([
      parseDate('2024-06-01'),
      parseDate('2024-06-15'),
    ]);
    return (
      <DatePicker
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="期間を選択"
        selectionMode="range"
      />
    );
  },
};

/**
 * 複数日選択
 */
export const MultipleSelection: Story = {
  name: '複数選択',
  render: () => {
    const [value, setValue] = useState([
      parseDate('2024-06-01'),
      parseDate('2024-06-15'),
      parseDate('2024-06-22'),
    ]);
    return (
      <DatePicker
        value={value}
        onValueChange={(details) => setValue(details.value)}
        placeholder="複数の日付を選択"
        selectionMode="multiple"
      />
    );
  },
};

/**
 * 最小・最大日付制限
 */
export const WithMinMax: Story = {
  name: '最小・最大つき',
  args: {
    placeholder: '予約可能日を選択',
    min: parseDate('2024-06-01'),
    max: parseDate('2024-12-31'),
  },
};

/**
 * 無効状態
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    placeholder: '選択できません',
    disabled: true,
  },
};

/**
 * 英語ロケール
 */
export const EnglishLocale: Story = {
  name: '英語表示',
  args: {
    placeholder: 'Select date',
    locale: 'en-US',
  },
};

/**
 * セッション開催日選択
 */
export const SessionDate: Story = {
  name: '開催日',
  render: () => {
    const today = new Date();
    const todayString = today.toISOString().split('T')[0] ?? '';
    const minDate = parseDate(todayString);

    return (
      <div>
        <DatePicker placeholder="開催日を選択" min={minDate} />
        <p style={{ marginTop: '8px', color: '#666' }}>
          本日以降の日付を選択できます
        </p>
      </div>
    );
  },
};

export const SizesAndVariants: Story = {
  name: 'サイズとバリエーション',
  render: () => (
    <Grid columns={{ base: 1, md: 2 }} gap="3">
      {(['ring', 'field'] as const).map((focusStyle) => (
        <VStack key={focusStyle} alignItems="stretch" gap="3">
          {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
            <DatePicker
              key={size}
              size={size}
              focusStyle={focusStyle}
              placeholder={focusStyle + ' / ' + size}
            />
          ))}
        </VStack>
      ))}
    </Grid>
  ),
};
