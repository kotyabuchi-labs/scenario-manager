import { fn } from 'storybook/test';

import { Chip } from './Chip';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta<typeof Chip> = {
  title: 'Elements/Chip',
  component: Chip,
  tags: ['autodocs'],
  args: { onClick: fn() },
  argTypes: {
    label: {
      control: 'text',
      description: 'チップのラベル',
    },
    selected: {
      control: 'boolean',
      description: '選択状態',
    },
    removable: {
      control: 'boolean',
      description: '削除ボタンを表示',
    },
    disabled: {
      control: 'boolean',
      description: '無効状態',
    },
  },
};

export default meta;

type Story = StoryObj<typeof Chip>;

const chipGroup = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

/**
 * デフォルト
 */
export const Default: Story = {
  name: '既定',
  args: {
    label: 'CoC7版',
    selected: false,
  },
};

/**
 * 選択状態
 */
export const Selected: Story = {
  name: '選択中',
  args: {
    label: 'CoC7版',
    selected: true,
  },
};

/**
 * 通常・選択中・無効・削除可
 */
export const States: Story = {
  name: '状態',
  render: () => (
    <div className={chipGroup}>
      <Chip label="通常" />
      <Chip label="選択中" selected />
      <Chip label="無効" disabled />
      <Chip label="削除可" removable />
    </div>
  ),
};

/**
 * 削除可能なチップ
 */
export const Removable: Story = {
  name: '削除できる',
  args: {
    label: 'ホラー',
    removable: true,
  },
};

/**
 * 無効状態
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    label: '無効なチップ',
    disabled: true,
  },
};

/**
 * 選択可能なチップ一覧
 */
export const SelectableGroup: Story = {
  name: '選択できるグループ',
  render: () => (
    <div className={chipGroup}>
      <Chip label="ホラー" selected />
      <Chip label="ファンタジー" />
      <Chip label="SF" />
      <Chip label="現代" selected />
      <Chip label="歴史" />
    </div>
  ),
};

/**
 * 削除可能なチップ一覧（タグ表示）
 */
export const RemovableGroup: Story = {
  name: '削除できるグループ',
  render: () => (
    <div className={chipGroup}>
      <Chip label="ホラー" removable />
      <Chip label="初心者向け" removable />
      <Chip label="1時間以内" removable />
    </div>
  ),
};
