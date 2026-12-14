import { useState } from 'react';
import {
  List,
  ListBullets,
  SquaresFour,
  Table,
} from '@phosphor-icons/react/ssr';
import { expect } from 'storybook/test';

import { ToggleGroup } from './toggle-group';

import { css } from '@/styled-system/css';
import { Grid, VStack } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';
import type { ToggleItem } from './toggle-group';

const meta = {
  title: 'Elements/ToggleGroup',
  component: ToggleGroup,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof ToggleGroup>;

export default meta;

type Story = StoryObj<typeof meta>;

const defaultItems: ToggleItem[] = [
  { value: 'menu', item: <List size={20} />, label: 'メニュー表示' },
  { value: 'list', item: <ListBullets size={20} />, label: 'リスト表示' },
  { value: 'grid', item: <SquaresFour size={20} />, label: 'グリッド表示' },
  { value: 'table', item: <Table size={20} />, label: 'テーブル表示' },
];

const textItems: ToggleItem[] = [
  { value: 'menu', item: 'Menu', label: 'メニュー表示' },
  { value: 'list', item: 'List', label: 'リスト表示' },
  { value: 'grid', item: 'Grid', label: 'グリッド表示' },
  { value: 'table', item: 'Table', label: 'テーブル表示' },
];

/**
 * デフォルト（単一選択）
 */
export const Default: Story = {
  name: '既定',
  args: {
    items: defaultItems,
    defaultValue: 'menu',
  },
};

/**
 * デフォルト（単一選択,文字列）
 */
export const Text: Story = {
  name: 'テキスト',
  args: {
    items: textItems,
    defaultValue: 'menu',
  },
};

/**
 * 複数選択
 */
export const Multiple: Story = {
  name: '複数選択',
  args: {
    items: defaultItems,
    defaultValue: ['menu', 'list'],
    multiple: true,
  },
};

/**
 * 無効状態
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    items: defaultItems,
    defaultValue: 'menu',
    disabled: true,
  },
};

/**
 * 選択なし
 */
export const NoSelection: Story = {
  name: '選択なし',
  args: {
    items: defaultItems,
    defaultValue: '',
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
    const [value, setValue] = useState('menu');
    return (
      <div>
        <ToggleGroup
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

/**
 * 複数選択インタラクティブ
 */
export const MultipleInteractive: Story = {
  name: '複数選択・操作できる',
  args: {
    items: defaultItems,
    multiple: true,
  },
  render: () => {
    const [value, setValue] = useState(['menu']);
    return (
      <div>
        <ToggleGroup
          value={value}
          onValueChange={(details) => setValue(details.value)}
          items={defaultItems}
          multiple
        />
        <p className={css({ mt: '4', fontSize: 'sm', color: 'gray.500' })}>
          選択中: {value.join(', ') || 'なし'}
        </p>
      </div>
    );
  },
};

/** 文字の長さが異なる項目も等幅で並ぶ。 */
export const Wide: Story = {
  name: '広い幅',
  args: {
    items: [
      { value: 'menu', item: 'メニュー' },
      { value: 'list', item: 'リストで表示する' },
      { value: 'grid', item: '表' },
    ],
    defaultValue: 'menu',
    className: css({ width: '96' }),
  },
  play: async ({ canvas }) => {
    const [first = 0, ...others] = canvas
      .getAllByRole('radio')
      .map((item) => item.getBoundingClientRect().width);
    await expect(first).toBeGreaterThan(0);
    for (const width of others) {
      await expect(width).toBeCloseTo(first, 0);
    }
  },
};

export const Wrapped: Story = {
  name: '折り返し',
  args: {
    variant: 'wrapped',
    items: textItems,
    defaultValue: 'menu',
    className: css({ width: '36' }),
  },
};

export const SizesAndVariants: Story = {
  name: 'サイズとバリエーション',
  args: { items: textItems },
  render: () => (
    <Grid columns={{ base: 1, md: 2 }} gap="3">
      {(['default', 'wrapped'] as const).map((variant) => (
        <VStack key={variant} alignItems="stretch" gap="3">
          {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
            <div key={size}>
              <p>{variant + ' / ' + size}</p>
              <ToggleGroup
                items={textItems}
                defaultValue="menu"
                variant={variant}
                size={size}
              />
            </div>
          ))}
        </VStack>
      ))}
    </Grid>
  ),
};
