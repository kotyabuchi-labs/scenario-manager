import { useState } from 'react';

import { Tabs } from './tabs';

import { css } from '@/styled-system/css';
import { Grid, VStack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';
import type { TabItem } from './tabs';

const meta = {
  title: 'Elements/Tabs',
  component: Tabs,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof Tabs>;

export default meta;

type Story = StoryObj<typeof meta>;

const defaultItems: TabItem[] = [
  { value: 'tab1', label: 'タブ1', content: <div>タブ1の内容です</div> },
  { value: 'tab2', label: 'タブ2', content: <div>タブ2の内容です</div> },
  { value: 'tab3', label: 'タブ3', content: <div>タブ3の内容です</div> },
];

/**
 * デフォルトスタイル
 */
export const Default: Story = {
  name: '既定',
  args: {
    items: defaultItems,
    defaultValue: 'tab1',
  },
};

/**
 * アンダーラインスタイル
 */
export const Underline: Story = {
  name: '下線',
  args: {
    items: defaultItems,
    defaultValue: 'tab1',
    variant: 'underline',
  },
};

export const Segmented: Story = {
  name: '等幅のセグメント',
  args: {
    variant: 'segmented',
    listLabel: 'アクティビティの絞り込み',
    defaultValue: 'all',
    items: [
      { value: 'all', label: 'すべて', content: 'すべての活動' },
      { value: 'session', label: 'セッション', content: 'セッションの活動' },
      { value: 'scenario', label: 'シナリオ', content: 'シナリオの活動' },
    ],
  },
  decorators: [
    (Story) => (
      <div className={css({ w: 'asideColumnWidth', maxW: 'full' })}>
        <Story />
      </div>
    ),
  ],
};

/**
 * 無効タブあり
 */
export const WithDisabled: Story = {
  name: '無効なタブあり',
  args: {
    items: [
      { value: 'tab1', label: 'タブ1', content: <div>タブ1の内容です</div> },
      {
        value: 'tab2',
        label: 'タブ2（無効）',
        disabled: true,
        content: <div>タブ2の内容です</div>,
      },
      { value: 'tab3', label: 'タブ3', content: <div>タブ3の内容です</div> },
    ],
    defaultValue: 'tab1',
  },
};

/**
 * インタラクティブ
 */
export const Interactive: Story = {
  name: '操作できる',
  args: {
    items: defaultItems,
  },
  render: () => {
    const [value, setValue] = useState('tab1');
    return (
      <div>
        <Tabs
          value={value}
          onValueChange={(details) => setValue(details.value)}
          items={defaultItems}
        />
        <p className={css({ mt: '4', fontSize: 'sm', color: 'gray.500' })}>
          選択中: {value}
        </p>
      </div>
    );
  },
};

export const SizesAndVariants: Story = {
  name: 'サイズとバリエーション',
  args: { items: defaultItems, defaultValue: 'tab1' },
  render: (args) => (
    <VStack alignItems="stretch" gap="4">
      <Tabs {...args} variant="default" listLabel="デフォルト" />
      <Tabs {...args} variant="underline" listLabel="下線" />
      <Grid columns={{ base: 1, md: 2 }} gap="3">
        {(['raised', 'none'] as const).map((selectionShadow) => (
          <VStack key={selectionShadow} alignItems="stretch" gap="3">
            {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
              <div key={size}>
                <p>{selectionShadow + ' / ' + size}</p>
                <Tabs
                  {...args}
                  variant="segmented"
                  size={size}
                  selectionShadow={selectionShadow}
                  listLabel={selectionShadow + ' / ' + size}
                />
              </div>
            ))}
          </VStack>
        ))}
      </Grid>
    </VStack>
  ),
};
